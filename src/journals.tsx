import { useState } from 'react';
import { Alert, Keyboard } from 'react-native';
import { removeDecision, removeIssue, saveDecision, saveIssue } from './db';
import { fullDate, type Project, type Task } from './model';
import type { Nav } from './navigation';
import { useNotice } from './project-notice';
import { act, useData } from './state';
import { Action, Box, C, Field, Frame, Heading, Hit, I, IconButton, T, Top } from './ui';

type Entry={id:string;title:string;text:string;solution?:string;createdAt:number};

export function Journal({project,task,nav}:{project?:Project;task?:Task;nav:Nav}){
  const data=useData();
  const issue=!!task;
  const notice=useNotice();
  const entries:Entry[]=task
    ?data.issues.filter(e=>e.taskId===task.id).map(e=>({id:e.id,title:e.title,text:e.problem,solution:e.solution,createdAt:e.createdAt}))
    :data.decisions.filter(e=>e.projectId===project?.id).map(e=>({id:e.id,title:e.title,text:e.reason,createdAt:e.createdAt}));
  const [editor,setEditor]=useState<Entry|null>(null);
  const heading=issue?'Hata kayıtları':'Karar günlüğü';
  const newText=issue?'Hata kaydı ekle':'Karar ekle';

  if(editor)return <EntryEditor issue={issue} entry={editor} close={()=>setEditor(null)} save={async(title,text,solution)=>{
    await act(
      ()=>task?saveIssue(task.id,title,text,solution,editor.id||undefined):saveDecision(project!.id,title,text,editor.id||undefined),
      ()=>{setEditor(null);notice({title:issue?'Hata kaydı kaydedildi':'Karar kaydedildi'});},
    );
  }} remove={editor.id?()=>Alert.alert(issue?'Hata kaydı silinsin mi?':'Karar silinsin mi?',editor.title,[
    {text:'Vazgeç',style:'cancel'},
    {text:'Sil',style:'destructive',onPress:()=>void act(
      ()=>task?removeIssue(editor.id,task.id):removeDecision(editor.id,project!.id),
      ()=>{setEditor(null);notice({title:issue?'Hata kaydı silindi':'Karar silindi',danger:true});},
    )},
  ]):undefined}/>;

  function add(){setEditor({id:'',title:'',text:'',solution:'',createdAt:0});}
  return <Frame bodyHeight={Math.max(455,295+entries.length*88)}>
    <Top back={nav.back} right={{icon:'plus',label:newText,action:add}}/>
    <Heading title={heading} subtitle={task?.title??project?.name} y={116} size={36}/>
    {!entries.length&&<T y={207} w={352} size={14} col={C.soft} lines={3}>
      {issue?'Karşılaştığın hatayı ve bulduğun çözümü bu göreve kaydet.':'Projedeki önemli seçimleri ve gerekçelerini kaydet.'}
    </T>}
    {entries.map((entry,i)=><Hit key={entry.id} x={24} y={175+i*88} w={352} h={79} label={entry.title}
      action={()=>setEditor(entry)}>
      <Box x={0} y={0} w={352} h={79} r={9} fill={C.surface} stroke={C.line}/>
      <T x={13} y={27} w={301} size={15} weight="semi">{entry.title}</T>
      <T x={13} y={53} w={301} size={12} col={C.dim}>
        {task?(entry.solution?'Çözüldü':'Çözüm bekliyor')+' · ':''}{fullDate(entry.createdAt)}
      </T>
      <I x={334} y={24} name="right" size={15} col={C.dim}/>
    </Hit>)}
    <Action y={Math.max(265,186+entries.length*88)} title={newText} icon="plus" onPress={add}/>
  </Frame>;
}

function EntryEditor({issue,entry,close,save,remove}:{
  issue:boolean;entry:Entry;close:()=>void;save:(title:string,text:string,solution:string)=>Promise<void>;remove?:()=>void;
}){
  const [title,setTitle]=useState(entry.title),[text,setText]=useState(entry.text),[solution,setSolution]=useState(entry.solution??'');
  const [busy,setBusy]=useState(false);
  const actionY=issue?540:386;
  async function commit(){
    if(busy||!title.trim()||!text.trim())return;
    Keyboard.dismiss();
    setBusy(true);
    await save(title,text,solution);
    setBusy(false);
  }
  return <Frame bodyHeight={actionY+135} keyboardShouldPersistTaps="always">
    <Top back={close} close/>
    {remove&&<IconButton x={370} y={63} icon="trash" label={issue?'Hata kaydını sil':'Kararı sil'} col={C.danger} onPress={remove}/>}
    <Heading title={issue?'Hata kaydı':'Proje kararı'} y={118} size={38}/>
    <Field y={151} label={issue?'Hata başlığı':'Karar'} value={title} onChange={setTitle} maxLength={120}/>
    <Field y={240} label={issue?'Ne oldu?':'Neden bu kararı aldın?'} value={text} onChange={setText} multiline h={96} maxLength={2400}/>
    {issue&&<Field y={389} label="Nasıl çözdün? · İsteğe bağlı" value={solution} onChange={setSolution} multiline h={109} maxLength={2400}/>}
    <Action y={actionY} title="Kaydet" disabled={busy||!title.trim()||!text.trim()} onPress={()=>void commit()}/>
  </Frame>;
}
