import * as SQLite from 'expo-sqlite';
import type { Activity, Data, Label, Media, Priority, Project, Review, Status, Step, Task } from './model';
import { dayId, days, monday, newId } from './model';

type Db = SQLite.SQLiteDatabase;
const schema = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS projects(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, color TEXT NOT NULL,
  area TEXT NOT NULL, deadline TEXT, icon TEXT NOT NULL, starred INTEGER NOT NULL DEFAULT 0,
  createdAt INTEGER NOT NULL, archivedAt INTEGER, tech TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS tasks(
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL, note TEXT NOT NULL, status TEXT NOT NULL, priority TEXT NOT NULL,
  labels TEXT NOT NULL, dueOn TEXT, createdAt INTEGER NOT NULL, completedAt INTEGER, position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS steps(
  id TEXT PRIMARY KEY, taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL, done INTEGER NOT NULL, position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS media(
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  taskId TEXT REFERENCES tasks(id) ON DELETE CASCADE, kind TEXT NOT NULL,
  name TEXT NOT NULL, file TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, addedAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS activities(
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  taskId TEXT REFERENCES tasks(id) ON DELETE CASCADE, type TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews(
  week TEXT PRIMARY KEY, goal TEXT NOT NULL, projectId TEXT REFERENCES projects(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tasks_project_status ON tasks(projectId,status,position);
CREATE INDEX IF NOT EXISTS tasks_due ON tasks(dueOn);
CREATE INDEX IF NOT EXISTS tasks_dates ON tasks(completedAt,createdAt);
CREATE INDEX IF NOT EXISTS activity_date ON activities(at DESC);
CREATE INDEX IF NOT EXISTS steps_task ON steps(taskId,position);
CREATE INDEX IF NOT EXISTS media_owner ON media(projectId,taskId,kind);
PRAGMA user_version = 1;`;

let dbPromise: Promise<Db> | undefined;
let pending: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function openDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('izlek.db');
      await db.execAsync(schema);
      if (__DEV__) await prepareDemo(db);
      return db;
    })().catch(error=>{ dbPromise=undefined; throw error; });
  }
  return dbPromise;
}

export function write<T>(job: (db: Db) => Promise<T>): Promise<T> {
  const operation = pending.then(async () => {
    const db=await openDb();
    let result!: T;
    await db.withTransactionAsync(async () => { result=await job(db); });
    for (const listener of listeners) listener();
    return result;
  });
  pending=operation.catch(()=>undefined);
  return operation;
}

export async function readData(): Promise<Data> {
  await pending;
  const db=await openDb();
  const [projects,tasks,steps,media,activities,reviews,meta]=await Promise.all([
    db.getAllAsync<Omit<Project,'tech'>&{tech:string}>('SELECT * FROM projects ORDER BY starred DESC, createdAt DESC'),
    db.getAllAsync<Omit<Task,'labels'>&{labels:string}>('SELECT * FROM tasks ORDER BY position,createdAt'),
    db.getAllAsync<Step>('SELECT * FROM steps ORDER BY position'),
    db.getAllAsync<Media>('SELECT * FROM media ORDER BY addedAt'),
    db.getAllAsync<Activity>('SELECT * FROM activities ORDER BY at DESC'),
    db.getAllAsync<Review>('SELECT * FROM reviews ORDER BY week DESC'),
    db.getFirstAsync<{value:string}>("SELECT value FROM meta WHERE key='lastBackup'"),
  ]);
  return {
    projects:projects.map(p=>({...p,tech:JSON.parse(p.tech) as string[]})),
    tasks:tasks.map(t=>({...t,labels:JSON.parse(t.labels) as Label[]})),
    steps,media,activities,reviews,lastBackup:meta?JSON.parse(meta.value):null,
  };
}

export type ProjectInput = { name:string; description:string; area:string; deadline:string|null; color:string; tech:string[] };
export type TaskInput = { title:string; note:string; projectId:string; status:Status; priority:Priority; labels:Label[]; dueOn:string|null };

export function saveProject(input: ProjectInput, id?: string) {
  return write(async db=>{
    if(id) {
      await db.runAsync('UPDATE projects SET name=?,description=?,area=?,deadline=?,color=?,tech=? WHERE id=?',
        input.name.trim(),input.description.trim(),input.area.trim(),input.deadline,input.color,JSON.stringify(input.tech),id);
      return id;
    }
    const key=newId();
    await db.runAsync('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      key,input.name.trim(),input.description.trim(),input.color,input.area.trim(),input.deadline,
      'projects',0,Date.now(),null,JSON.stringify(input.tech));
    return key;
  });
}

export function starProject(project: Project) {
  return write(db=>db.runAsync('UPDATE projects SET starred=1-starred WHERE id=?',project.id));
}

async function event(db: Db,projectId: string,taskId: string|null,type: Activity['type'],at=Date.now()) {
  await db.runAsync('INSERT INTO activities VALUES(?,?,?,?,?)',newId(),projectId,taskId,type,at);
}

async function updateStatus(db: Db, id: string, status: Status) {
  const task=await db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id=?',id);
  if(!task || task.status===status) return;
  const now=Date.now();
  await db.runAsync('UPDATE tasks SET status=?,completedAt=? WHERE id=?',status,status==='done'?now:null,id);
  if(status==='doing') await event(db,task.projectId,id,'started',now);
  if(status==='done') await event(db,task.projectId,id,'completed',now);
}

export function setStatus(id:string,status:Status) { return write(db=>updateStatus(db,id,status)); }

export function undoStatus(before: Task) {
  return write(async db=>{
    if(before.status!=='done'){
      await db.runAsync("DELETE FROM activities WHERE id=(SELECT id FROM activities WHERE taskId=? AND type='completed' ORDER BY at DESC LIMIT 1)",before.id);
    }
    await db.runAsync('UPDATE tasks SET status=?,completedAt=? WHERE id=?',before.status,before.completedAt,before.id);
  });
}

export function saveTask(input: TaskInput, id?: string) {
  return write(async db=>{
    if(id) {
      await db.runAsync('UPDATE tasks SET title=?,note=?,priority=?,labels=?,dueOn=? WHERE id=?',
        input.title.trim(),input.note.trim(),input.priority,JSON.stringify(input.labels),input.dueOn,id);
      await updateStatus(db,id,input.status);
      return id;
    }
    const key=newId(), now=Date.now();
    await db.runAsync('INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      key,input.projectId,input.title.trim(),input.note.trim(),input.status,input.priority,
      JSON.stringify(input.labels),input.dueOn,now,input.status==='done'?now:null,now);
    if(input.status!=='todo') await event(db,input.projectId,key,input.status==='doing'?'started':'completed',now);
    return key;
  });
}

export function moveTask(taskId:string,status:Status,beforeId?:string) {
  return write(async db=>{
    const current=await db.getFirstAsync<{projectId:string}>('SELECT projectId FROM tasks WHERE id=?',taskId);
    if(!current) return;
    await updateStatus(db,taskId,status);
    if(status==='done') return;
    const cards=await db.getAllAsync<{id:string;position:number}>(
      'SELECT id,position FROM tasks WHERE projectId=? AND status=? AND id<>? ORDER BY position,createdAt',
      current.projectId,status,taskId);
    const anchor=cards.findIndex(c=>c.id===beforeId);
    const index=anchor<0?cards.length:anchor;
    const prev=cards[index-1]?.position;
    const next=cards[index]?.position;
    const position=prev===undefined?(next??1024)-1024:next===undefined?prev+1024:prev+(next-prev)/2;
    if((prev===undefined||position>prev)&&(next===undefined||position<next)){
      await db.runAsync('UPDATE tasks SET position=? WHERE id=?',position,taskId);
      return;
    }
    cards.splice(index,0,{id:taskId,position:0});
    for(let i=0;i<cards.length;i++) await db.runAsync('UPDATE tasks SET position=? WHERE id=?',i*1024,cards[i]!.id);
  });
}

export function setDue(id:string,dueOn:string|null) { return write(db=>db.runAsync('UPDATE tasks SET dueOn=? WHERE id=?',dueOn,id)); }
export function addStep(taskId:string,title:string) {
  return write(db=>db.runAsync('INSERT INTO steps VALUES(?,?,?,?,?)',newId(),taskId,title.trim(),0,Date.now()));
}
export function toggleStep(id:string) { return write(db=>db.runAsync('UPDATE steps SET done=1-done WHERE id=?',id)); }
export function removeTask(id:string) { return write(db=>db.runAsync('DELETE FROM tasks WHERE id=?',id)); }

export function addMedia(m: Media) {
  return write(async db=>{
    if(m.kind==='cover') await db.runAsync("DELETE FROM media WHERE projectId=? AND kind='cover'",m.projectId);
    await db.runAsync('INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?)',
      m.id,m.projectId,m.taskId,m.kind,m.name,m.file,m.mime,m.size,m.addedAt);
  });
}
export function removeMedia(id:string) { return write(db=>db.runAsync('DELETE FROM media WHERE id=?',id)); }

export function archiveProject(id:string) {
  return write(async db=>{
    const open=await db.getFirstAsync<{n:number}>("SELECT COUNT(*) AS n FROM tasks WHERE projectId=? AND status<>'done'",id);
    if(open?.n) throw new Error('Projeyi arşivlemeden önce açık görevlerini bitir.');
    const now=Date.now();
    const result=await db.runAsync('UPDATE projects SET archivedAt=? WHERE id=? AND archivedAt IS NULL',now,id);
    if(result.changes) await event(db,id,null,'archived',now);
  });
}

export function saveReview(week:string,goal:string,projectId:string|null) {
  return write(db=>db.runAsync('INSERT OR REPLACE INTO reviews VALUES(?,?,?)',week,goal.trim(),projectId));
}

export function saveBackupInfo(at:number,bytes:number) {
  return write(db=>db.runAsync("INSERT OR REPLACE INTO meta VALUES('lastBackup',?)",JSON.stringify({at,bytes})));
}

async function prepareDemo(db: Db) {
  const initialized=await db.getFirstAsync("SELECT key FROM meta WHERE key='demo-prepared'");
  if(initialized) return;
  const now=new Date(),base=new Date(now.getFullYear(),now.getMonth(),now.getDate(),9,18);
  const time=(offset:number)=>+days(base,offset);
  const id=(offset:number)=>dayId(days(base,offset));
  const anchor=monday(base);
  const deadline=dayId(new Date(base.getFullYear(),base.getMonth()+1,0,12));
  await db.withTransactionAsync(async()=>{
    const examples:Array<[string,string,string,string,Project['icon'],number|null,string[]]>= [
      ['movie','Movie app','TMDB tabanlı film keşif uygulaması.','#F4F4F4','grid',null,['react','typescript','tailwindcss','shadcnui','reactquery']],
      ['site','Kişisel Site','','#9FB5C7','projects',null,['astro','tailwindcss','typescript','vercel']],
      ['photo','Fotoğraf Arşivi','','#C1C4C7','image',null,['kotlin','jetpackcompose','sqlite']],
      ['notes','Cep Notları','','#9FCEB4','note',time(-5),['kotlin','jetpackcompose','sqlite']],
      ['film','Film Defteri','','#9FCEB4','grid',time(-13),['vuedotjs','vite','supabase']],
    ];
    for(let i=0;i<12;i++){
      const names=['Kitap Notları','Bütçe Paneli','Renk Defteri','Koleksiyon','Günlük','Çizim Alanı',
        'İlham Panosu','Okuma Listesi','Mini Rehber','Yer İmleri','Ses Arşivi','Tarif Defteri'];
      examples.push(['past'+i,names[i]!,'','#9FCEB4','note',time(-24-i*26),['typescript','sqlite']]);
    }
    for(let i=0;i<examples.length;i++){
      const [key,name,desc,color,icon,archive,tech]=examples[i]!;
      const created=archive===null?time(-12-i):archive-11*86400000;
      await db.runAsync('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        key,name,desc,color,key==='movie'?'Frontend':'',key==='movie'?deadline:null,icon,
        key==='movie'?1:0,created,archive,JSON.stringify(tech));
    }
    const insertTask=async(key:string,projectId:string,title:string,status:Status,offset:number|null,position:number,label:Label,note='')=>{
      const complete=status==='done'?time(offset??0)-(position%3)*900000:null;
      const created=complete!==null?complete-2*86400000:time(-3);
      await db.runAsync('INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        key,projectId,title,note,status,key==='discover'?'high':'normal',JSON.stringify([label]),
        offset===null?null:id(offset),created,complete,position);
      if(complete) await event(db,projectId,key,'completed',complete);
    };
    await insertTask('discover','movie','Keşfet ekranı','doing',0,0,'Arayüz','Önce küçük ekran ölçülerinde kontrol et.');
    await insertTask('palette','site','Renk paletini seç','todo',0,1,'Arayüz');
    await insertTask('film-cards','movie','Film kartlarını çiz','done',0,3,'Arayüz','Film kartlarının liste ve boş durum örnekleri.');
    await insertTask('site-layout','site','Liste görünümünü düzenle','done',0,4,'Arayüz');
    await insertTask('site-preview','site','Önizleme bağlantısı hazırla','done',0,5,'Test');
    await insertTask('search','movie','Arama filtreleri','doing',1,7,'API');
    const rest:Array<[string,string,string,Status,number|null,Label]>= [
      ['trailer','movie','Fragman görünümü','todo',2,'Arayüz'],['favorites','movie','Favori listesi','todo',3,'Özellik'],
      ['notify','movie','Bildirim ayarları','todo',null,'Özellik'],['states','movie','Boş durumlar','todo',null,'Arayüz'],
      ['theme','movie','Tema geçişini kur','done',-1,'Özellik'],['first','movie','İlk ekranı tasarla','done',-1,'Özellik'],
      ['structure','movie','Proje yapısını kur','done',-2,'Özellik'],['site-nav','site','Gezinmeyi düzenle','done',-1,'Arayüz'],
      ['site-test','site','Mobil görünümü test et','doing',2,'Test'],['site-copy','site','Proje metinlerini yaz','todo',4,'Özellik'],
      ['site-a11y','site','Erişilebilirliği kontrol et','todo',5,'Test'],
      ['photo-albums','photo','Albüm görünümünü tasarla','todo',null,'Arayüz'],
      ['photo-picker','photo','Fotoğraf seçiciyi ekle','todo',null,'Özellik'],
      ['photo-sort','photo','Albüm sıralamasını belirle','todo',null,'Özellik'],
      ['photo-test','photo','Arşiv akışını test et','todo',null,'Test'],
    ];
    for(let n=0;n<rest.length;n++){
      const [key,p,title,s,offset,label]=rest[n]!;
      await insertTask(key,p,title,s,offset,n+10,label);
    }
    const archived=['Boş ekranı düzenle','Not aramayı bitir','Yeni not akışını kur','Not detayını tasarla',
      'Koyu tema ekle','Liste görünümünü yap','Veri modelini oluştur','İlk taslağı çiz'];
    for(let i=0;i<archived.length;i++) await insertTask('note-'+i,'notes',archived[i]!,'done',[-5,-5,-7,-8,-9,-12,-15,-16][i]!,i,'Özellik');
    for(let i=0;i<6;i++) await insertTask('film-'+i,'film',['Film listesini kur','Favorileri sakla','Notları düzenle','Listeyi test et','Kapakları düzenle','İlk taslağı çiz'][i]!,'done',-13-i,i,'Özellik');
    for(let i=0;i<12;i++){
      for(let j=0;j<12;j++) await insertTask('past-'+i+'-'+j,'past'+i,
        ['İlk taslağı çiz','Akışı doğrula','Görevleri grupla','Yeni görünümü hazırla','Ayarları ekle','Listeyi test et'][j%6]!,
        'done',-24-i*26-j,j,'Özellik');
      await event(db,'past'+i,null,'archived',time(-24-i*26));
    }
    const steps=['Ekran taslağı','Film kartları','Boş durum','Son kontrol'];
    for(let i=0;i<steps.length;i++) await db.runAsync('INSERT INTO steps VALUES(?,?,?,?,?)','disc-step-'+i,'discover',steps[i]!,+(i<2),i);
    const filmSteps=['Kart düzenini çiz','Poster oranlarını kontrol et','Boş durumu ekle'];
    for(let i=0;i<filmSteps.length;i++) await db.runAsync('INSERT INTO steps VALUES(?,?,?,?,?)','film-step-'+i,'film-cards',filmSteps[i]!,1,i);
    await event(db,'movie','discover','started',+base-33*60000);
    await event(db,'notes',null,'archived',time(-5));
    await event(db,'film',null,'archived',time(-13));
    await db.runAsync('INSERT INTO reviews VALUES(?,?,?)',dayId(days(anchor,-7)),'Keşfet akışını tamamla.','movie');
    await db.runAsync("INSERT INTO meta VALUES('demo-prepared','1')");
  });
}

export function restoreDatabase(source: Db) {
  const operation = pending.then(async()=>{
    await SQLite.backupDatabaseAsync({sourceDatabase:source,destDatabase:await openDb()});
    for (const listener of listeners)listener();
  });
  pending=operation.catch(()=>undefined);
  return operation;
}
