import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as SQLite from 'expo-sqlite';
import { Unzip, UnzipInflate, Zip, ZipPassThrough, strToU8 } from 'fflate';
import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { backupPicker } from './backup-picker';
import { openDb, restoreDatabase, saveBackupInfo } from './db';
import { mediaFolder, removeLocalFile } from './media';
import { dayId, formatBytes, fullDate, newId, type Media } from './model';
import type { Nav } from './navigation';
import { act, useData } from './state';
import { Action, Box, C, Frame, Heading, Hit, I, Line, Section, StateMark, T, Top } from './ui';

const chunkSize=128*1024;
const databaseName='izlek.db';
const manifestName='manifest.json';
const mediaName=/^media\/[a-z0-9]{1,80}(\.[a-z0-9]{1,8})?$/;
const backupFolder=new Directory(Paths.document,'izlek-yedekler');
type BackupManifest={version:1;createdAt:number};
type Inspection={
  folder:Directory; originalName:string; size:number; createdAt:number;
  projects:number; tasks:number; pictures:number; attachments:number;
};

function newFolder() {
  const folder=new Directory(Paths.cache,'izlek-'+newId());
  folder.create({intermediates:true});
  return folder;
}

async function createBackup(){
  const folder=newFolder();
  const createdAt=Date.now();
  backupFolder.create({idempotent:true,intermediates:true});
  const file=new File(backupFolder,'izlek-'+dayId(createdAt)+'-'+createdAt+'.zip');
  const snapshot=await SQLite.openDatabaseAsync(databaseName,{},folder.uri);
  try {
    await SQLite.backupDatabaseAsync({sourceDatabase:await openDb(),destDatabase:snapshot});
    const media=await snapshot.getAllAsync<{file:string}>('SELECT file FROM media');
    file.create();
    const handle=await file.open();
    let chain:Promise<void>=Promise.resolve(),encodingError:Error|null=null;
    const zip=new Zip((error,bytes)=>{
      if(error){encodingError=error;return;}
      if(bytes.length)chain=chain.then(()=>handle.writeBytes(bytes));
    });
    try {
      const meta=new ZipPassThrough(manifestName);
      zip.add(meta);meta.push(strToU8(JSON.stringify({version:1,createdAt} satisfies BackupManifest)),true);
      await chain;
      async function add(name:string,source:File){
        if(!source.exists)throw new Error('Yedeklenecek bir dosya eksik.');
        const input=await source.open(), entry=new ZipPassThrough(name);
        zip.add(entry);
        try {
          let left=source.size;
          while(left>0){
            const bytes=await input.readBytes(Math.min(chunkSize,left));
            if(!bytes.length)throw new Error('Yedeklenecek dosya beklenenden kısa.');
            entry.push(bytes,false);left-=bytes.length;await chain;
          }
          entry.push(new Uint8Array(0),true);await chain;
        } finally { await input.close(); }
      }
      await add(databaseName,new File(folder,databaseName));
      for(const item of media)if(mediaName.test('media/'+item.file))await add('media/'+item.file,new File(mediaFolder,item.file));
      zip.end();await chain;
      if(encodingError)throw encodingError;
    } finally { await handle.close(); }
    await saveBackupInfo(createdAt,file.size);
    return file;
  } catch(error){
    if(file.exists)file.delete();
    throw error;
  } finally {
    await snapshot.closeAsync();
    folder.delete();
  }
}

async function unpack(source:File,folder:Directory){
  const outputMedia=new Directory(folder,'media');
  outputMedia.create();
  const seen=new Set<string>();
  let state:Promise<void>=Promise.resolve(),error:Error|null=null;
  const handles:Array<{close:()=>void}>=[];
  const unpacker=new Unzip(item=>{
    const name=item.name;
    if(seen.has(name)||!([databaseName,manifestName].includes(name)||mediaName.test(name))){
      error=new Error('Yedek dosyasının içeriği geçersiz.');
      return;
    }
    seen.add(name);
    const dest=new File(folder,...name.split('/'));
    const ready=state.then(async()=>{dest.create();const handle=await dest.open();handles.push(handle);return handle;});
    state=ready.then(()=>undefined);
    let expanded=0;
    item.ondata=(err,bytes,last)=>{
      if(err){error=err;return;}
      expanded+=bytes.length;
      if(expanded>500*1024*1024 || (name===manifestName&&expanded>5000)){
        error=new Error('Yedek dosyası desteklenen boyutu aşıyor.');
        return;
      }
      state=state.then(async()=>{
        const handle=await ready;
        if(bytes.length)await handle.writeBytes(bytes);
        if(last){await handle.close();handles.splice(handles.indexOf(handle),1);}
      });
    };
    item.start();
  });
  unpacker.register(UnzipInflate);
  const input=await source.open();
  try {
    let left=source.size;
    while(left>0){
      const next=await input.readBytes(Math.min(chunkSize,left));
      if(!next.length)throw new Error('Yedek dosyası okunamadı.');
      left-=next.length;
      unpacker.push(next,left===0);
      await state;
      if(error)throw error;
    }
    if(handles.length||!seen.has(databaseName)||!seen.has(manifestName))throw new Error('Yedek dosyası eksik.');
  } finally {
    await input.close();
    for(const handle of handles){ try { handle.close(); } catch { /* The handle may have closed during extraction. */ } }
  }
}

async function chooseBackup():Promise<Inspection|null>{
  const result=await DocumentPicker.getDocumentAsync({type:['application/zip','application/x-zip-compressed','application/octet-stream'],
    copyToCacheDirectory:true,multiple:false});
  if(result.canceled||!result.assets[0])return null;
  return inspectBackup(new File(result.assets[0].uri),result.assets[0].name);
}

async function inspectBackup(source:File,originalName:string):Promise<Inspection>{
  const folder=newFolder();
  try {
    await unpack(source,folder);
    const manifest=JSON.parse(await new File(folder,manifestName).text()) as BackupManifest;
    if(manifest.version!==1||!Number.isSafeInteger(manifest.createdAt))throw new Error('İzlek yedek sürümü desteklenmiyor.');
    const snapshot=await SQLite.openDatabaseAsync(databaseName,{},folder.uri);
    try {
      const check=await snapshot.getFirstAsync<{integrity_check:string}>('PRAGMA integrity_check');
      const keys=await snapshot.getAllAsync('PRAGMA foreign_key_check');
      if(check?.integrity_check!=='ok'||keys.length)throw new Error('Yedek veritabanı sağlam değil.');
      const version=await snapshot.getFirstAsync<{user_version:number}>('PRAGMA user_version');
      if(version?.user_version!==1)throw new Error('İzlek veritabanı sürümü desteklenmiyor.');
      const projects=(await snapshot.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM projects'))?.n??0;
      const tasks=(await snapshot.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM tasks'))?.n??0;
      const media=await snapshot.getAllAsync<Pick<Media,'kind'|'file'|'size'>>('SELECT kind,file,size FROM media');
      for(const m of media){
        if(!mediaName.test('media/'+m.file))throw new Error('Yedekte geçersiz dosya adı var.');
        const item=new File(folder,'media',m.file);
        if(!item.exists||item.size!==m.size)throw new Error('Yedekte eksik veya bozuk dosya var.');
      }
      return {folder,originalName,size:source.size,createdAt:manifest.createdAt,projects,tasks,
        pictures:media.filter(m=>m.kind!=='attachment').length,attachments:media.filter(m=>m.kind==='attachment').length};
    } finally { await snapshot.closeAsync(); }
  } catch(error){folder.delete();throw error;}
}

async function applyBackup(result:Inspection){
  mediaFolder.create({idempotent:true,intermediates:true});
  const source=await SQLite.openDatabaseAsync(databaseName,{},result.folder.uri);
  const previous=(await (await openDb()).getAllAsync<{file:string}>('SELECT file FROM media')).map(m=>m.file);
  const added:string[]=[];
  try {
    const files=await source.getAllAsync<{id:string;file:string}>('SELECT id,file FROM media');
    await source.withTransactionAsync(async()=>{
      for(const f of files){
        const extension=f.file.includes('.')?'.'+f.file.split('.').pop():'';
        const next=newId()+extension;
        new File(result.folder,'media',f.file).copy(new File(mediaFolder,next));
        added.push(next);
        await source.runAsync('UPDATE media SET file=? WHERE id=?',next,f.id);
      }
      if(__DEV__)await source.runAsync("INSERT OR IGNORE INTO meta VALUES('demo-prepared','1')");
    });
    await restoreDatabase(source);
  } catch(error){ for(const f of added)removeLocalFile(f); throw error; }
  finally { await source.closeAsync(); }
  for(const old of previous)removeLocalFile(old);
}

export function Backup({nav,importId}:{nav:Nav;importId?:string}){
  const data=useData();
  const [preview,setPreview]=useState<Inspection|null>(null),[busy,setBusy]=useState(false);
  useEffect(()=>()=>{if(preview?.folder.exists)preview.folder.delete();},[preview]);
  useEffect(()=>{
    if(!busy)return;
    const listener=BackHandler.addEventListener('hardwareBackPress',()=>true);
    return ()=>listener.remove();
  },[busy]);
  useEffect(()=>{
    if(!importId||!backupPicker)return;
    const picker=backupPicker;
    let active=true;
    setBusy(true);
    void act(async()=>{
      const selected=await picker.read(importId);
      return selected?inspectBackup(new File(selected.uri),selected.name):null;
    },result=>{
      if(active&&result)setPreview(result);
      else if(result?.folder.exists)result.folder.delete();
    }).finally(()=>{
      if(active){picker.clear(importId);setBusy(false);}
    });
    return ()=>{active=false;};
  },[importId]);
  async function exportFile(){
    if(busy)return;
    setBusy(true);
    await act(async()=>{
      const file=await createBackup();
      if(await Sharing.isAvailableAsync())await Sharing.shareAsync(file.uri,{mimeType:'application/zip',dialogTitle:'İzlek yedeğini dışa aktar'});
    });
    setBusy(false);
  }
  async function inspect(local=false){
    if(busy)return;
    setBusy(true);
    await act(async()=>{
      if(!local){
        if(!backupPicker)return chooseBackup();
        await backupPicker.open();
        return null;
      }
      const file=backupFolder.exists?backupFolder.list().find((item):item is File=>
        item instanceof File&&item.name.endsWith('-'+data.lastBackup?.at+'.zip')):undefined;
      if(!file)throw new Error('Son yedek dosyası bulunamadı. Başka bir dosya seçebilirsin.');
      return inspectBackup(file,file.name);
    },value=>{if(value)setPreview(value);});
    setBusy(false);
  }
  async function restore(){
    if(busy||!preview)return;
    setBusy(true);
    await act(()=>applyBackup(preview),()=>{setPreview(null);nav.goTab('today');});
    setBusy(false);
  }
  if(preview)return <Frame bodyHeight={780}>
    <Top title="Yerel yedek" back={busy?undefined:()=>setPreview(null)}/>
    <Heading title="Yedeği geri yükle" y={121} size={35}/>
    <Box y={151} h={70} r={10} fill={C.surface} stroke={C.line}/>
    <I x={52} y={186} name="archive" size={24}/>
    <T x={76} y={183} w={282} size={15} weight="medium">{preview.originalName}</T>
    <T x={76} y={204} w={282} size={12} col={C.dim}>{fullDate(preview.createdAt)} · {formatBytes(preview.size)}</T>
    <Section title="Dosya içeriği" y={267}/>
    {[
      {title:'Projeler',count:preview.projects,icon:'projects'},{title:'Görevler',count:preview.tasks,icon:'today'},
      {title:'Proje ekran görüntüleri',count:preview.pictures,icon:'image'},{title:'Görev ekleri',count:preview.attachments,icon:'paperclip'},
    ].map((item,i)=><ViewRow key={item.title} item={item} y={277+i*46}/>)}
    <Box y={493} h={73} r={9} fill={C.raised} stroke={C.line}/>
    <T x={40} y={519} size={15} weight="semi">Mevcut veriler değiştirilecek</T>
    <T x={40} y={542} w={320} size={12} col={C.soft}>İzlek bu dosyadaki verileri kullanmaya başlayacak.</T>
    <Action y={665} h={50} title="Geri yükle" disabled={busy} onPress={()=>void restore()}/>
    <Action y={724} title="Vazgeç" style="quiet" disabled={busy} onPress={()=>setPreview(null)}/>
  </Frame>;
  return <Frame bodyHeight={752}>
    <Top title="Ayarlar" back={busy?undefined:nav.back}/>
    <Heading title="Yerel yedek" y={123} size={40}/>
    <T y={152} size={14} col={C.soft}>Projelerini ve görsellerini tek dosyada sakla.</T>
    <Box y={180} h={110} r={10} fill={C.surface} stroke={C.line}/>
    <I x={46} y={209} name="archive" size={20}/>
    <T x={65} y={214} size={14} weight="medium" col={C.soft}>Son yedek</T>
    <T x={39} y={250} size={22} weight="semi">{data.lastBackup?fullDate(data.lastBackup.at):'Henüz yedek yok'}</T>
    {data.lastBackup&&<>
      <T x={266} y={250} w={94} align="right" size={12} weight="mono" col={C.dim}>{formatBytes(data.lastBackup.bytes)}</T>
      <T x={39} y={271} size={11} col={C.dim}>Cihazda kayıtlı</T>
      <Hit x={24} y={180} w={352} h={110} label="Son yedeği aç" action={()=>void inspect(true)}/>
    </>}
    <Action y={320} h={51} title="Yedek dosyası oluştur" icon="download" disabled={busy} onPress={()=>void exportFile()}/>
    <Action y={386} h={51} title="Yedekten geri yükle" icon="upload" style="secondary" disabled={busy} onPress={()=>void inspect()}/>
    <Line y={472}/>
    <Section title="Yedeğe dahil" y={507}/>
    {['Projeler, görevler ve arşiv','Teknolojiler ve haftalık değerlendirmeler','Görev ekleri ve proje ekran görüntüleri'].map((s,i)=><ListCopy key={s} y={520+i*53} label={s}/>)}
  </Frame>;
}

function ListCopy({y,label}:{y:number;label:string}){
  return <>
    <StateMark x={34} y={y+19} size={17} state="done"/>
    <T x={53} y={y+24} w={322} size={14} weight="medium" col={C.soft}>{label}</T>
    <Line y={y+43}/>
  </>;
}
function ViewRow({y,item}:{y:number;item:{title:string;count:number;icon:string}}){
  return <>
    <I x={35} y={y+20} name={item.icon as 'projects'|'today'|'image'|'paperclip'} size={19} col={C.soft}/>
    <T x={56} y={y+25} size={14} weight="medium">{item.title}</T>
    <T x={305} w={71} y={y+25} align="right" size={12} weight="mono" col={C.soft}>{item.count}</T>
    <Line y={y+42}/>
  </>;
}
