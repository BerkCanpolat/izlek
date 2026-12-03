import { useState } from 'react';
import { removeProject, saveTemplate, starProject } from './db';
import { removeLocalFile } from './media';
import { useNotice } from './project-notice';
import type { Project } from './model';
import type { Nav } from './navigation';
import { act } from './state';
import { Action, Box, C, Field, Hit, I, MenuRow, Section, Sheet, T } from './ui';

type Props = {
  project: Project;
  nav: Nav;
  onClose: () => void;
  afterDelete?: () => void;
  initialMode?: 'options'|'delete';
};

export function ProjectMenu({project,nav,onClose,afterDelete,initialMode='options'}:Props) {
  const [mode,setMode]=useState<'options'|'delete'|'template'>(initialMode);
  const [name,setName]=useState(project.name);
  const [busy,setBusy]=useState(false);
  const archived=project.archivedAt!==null;
  const announce=useNotice();

  function cancelDelete(){
    if(busy)return;
    if(initialMode==='delete')onClose();
    else setMode('options');
  }

  function open(page:'edit-project'|'finish'){
    onClose();
    nav.open(page,{id:project.id});
  }
  async function destroy(){
    if(busy)return;
    setBusy(true);
    await act(async()=>{
      const paths=await removeProject(project.id);
      for(const path of paths)removeLocalFile(path);
    },()=>{onClose();afterDelete?.();announce({title:'Proje silindi',detail:project.name,danger:true});});
    setBusy(false);
  }
  if(mode==='delete')return <Sheet visible height={320} onClose={cancelDelete}>
    <I x={38} y={52} name="trash" size={22} col={C.danger}/>
    <T x={57} y={61} w={319} size={25} weight="semi">Proje silinsin mi?</T>
    <T y={97} w={352} size={16} weight="medium">{project.name}</T>
    <T y={125} w={352} lines={3} size={13} col={C.soft}>Proje, görevleri, istatistikleri ve ekli görselleriyle birlikte kalıcı olarak silinir.</T>
    <Hit x={24} y={182} w={352} h={50} label="Projeyi kalıcı olarak sil" action={()=>void destroy()}>
      <Box x={0} y={0} w={352} h={50} r={10} fill={C.dangerBg} stroke={C.dangerLine}/>
      <T x={0} w={352} y={31} align="center" size={15} weight="semi" col={C.danger}>{busy?'Siliniyor…':'Projeyi sil'}</T>
    </Hit>
    <Action y={245} h={47} title="Vazgeç" style="secondary" disabled={busy} onPress={cancelDelete}/>
  </Sheet>;

  if(mode==='template')return <Sheet visible height={294} onClose={()=>{if(!busy)setMode('options');}}>
    <Section y={47} title="Şablon olarak kaydet"/>
    <Field y={71} label="Şablon adı" value={name} maxLength={80} onChange={setName}/>
    <T y={157} w={352} size={13} lines={2} col={C.soft}>Teknoloji seti, görevler ve kontrol listesi adımları kaydedilir.</T>
    <Action y={210} title={busy?'Kaydediliyor…':'Şablonu kaydet'} disabled={busy||!name.trim()} onPress={async()=>{
      if(busy)return;
      setBusy(true);
      await act(()=>saveTemplate(project.id,name),()=>{
        onClose();
        nav.open('templates');
      });
      setBusy(false);
    }}/>
  </Sheet>;

  return <Sheet visible height={archived?257:365} onClose={onClose}>
    <Section y={47} title={archived?'Arşiv seçenekleri':'Proje seçenekleri'}/>
    {!archived&&<MenuRow y={62} icon="edit" title="Projeyi düzenle" onPress={()=>open('edit-project')}/>}
    <MenuRow y={archived?62:117} icon="star" title={project.starred?'Yıldızı kaldır':'Projeyi yıldızla'}
      onPress={()=>void act(()=>starProject(project),onClose)}/>
    {!archived&&<MenuRow y={172} icon="archive" title="Projeyi tamamla" onPress={()=>open('finish')}/>}
    <MenuRow y={archived?117:227} icon="note" title="Şablon olarak kaydet" onPress={()=>setMode('template')}/>
    <MenuRow y={archived?172:282} icon="trash" title="Projeyi sil" danger onPress={()=>setMode('delete')}/>
  </Sheet>;
}
