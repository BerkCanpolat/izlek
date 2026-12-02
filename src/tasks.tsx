import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { addStep, removeTask, saveTask, setStatus, toggleStep, type TaskInput } from './db';
import { DatePicker, ProjectPicker } from './fields';
import { deleteMedia, mediaSource, openAttachment, removeLocalFile, selectAttachments, storeMedia, type Picked } from './media';
import { clockTime, formatBytes, fromDay, fullDate, LABELS, PRIORITIES, STATUSES, type Label, type Priority, type Status, type Task } from './model';
import type { Nav } from './navigation';
import { act, useData } from './state';
import {
  Action,At,Box,C,ChoiceRow,Field,Frame,Heading,Hit,I,InlineInput,IconButton,Line,MenuRow,Progress,Section,
  Segments,Sheet,StateMark,T,TagRow,Top,useDesign,
} from './ui';

export function TaskForm({task,projectId,initial,nav}:{task?:Task;projectId?:string;initial?:Status;nav:Nav}){
  const data=useData();
  const [fields,setFields]=useState<TaskInput>(()=>({
    title:task?.title??'',note:task?.note??'',projectId:task?.projectId??projectId??data.projects.find(p=>p.archivedAt===null)?.id??'',
    status:task?.status??initial??'todo',priority:task?.priority??'normal',labels:task?.labels??[],dueOn:task?.dueOn??null,
  }));
  const [picked,setPicked]=useState<Picked[]>([]),[picker,setPicker]=useState<'project'|'date'|'priority'|null>(null);
  const [busy,setBusy]=useState(false);
  const project=data.projects.find(p=>p.id===fields.projectId);
  function set<K extends keyof TaskInput>(key:K,value:TaskInput[K]){setFields(f=>({...f,[key]:value}));}
  async function commit() {
    if(busy||!fields.title.trim()||!project)return;
    setBusy(true);
    await act(async()=>{
      const key=await saveTask(fields,task?.id);
      for(const file of picked)await storeMedia(file,fields.projectId,'attachment',key);
      return key;
    },()=>nav.back());
    setBusy(false);
  }
  return <Frame bodyHeight={789}>
    <Top back={nav.back} close/>
    <Heading title={task?'Görevi düzenle':'Yeni görev'} y={118} size={38}/>
    <Field y={149} label="Görev adı" value={fields.title} onChange={v=>set('title',v)} maxLength={120}/>
    <MenuRow y={210} icon="projects" title={project?.name??'Proje seç'} sub="Proje" trail={task?undefined:'Değiştir'}
      onPress={()=>task?undefined:setPicker('project')}/>
    <T y={291} size={12} weight="medium" col={C.soft}>Durum</T>
    <Segments y={303} items={STATUSES.map(x=>x.label)} active={STATUSES.findIndex(x=>x.value===fields.status)}
      onChange={i=>set('status',STATUSES[i]!.value)}/>
    <Field y={368} w={166} label="Son tarih" value={fields.dueOn?fullDate(fromDay(fields.dueOn)):''}
      onPress={()=>setPicker('date')} placeholder="Tarih seç"/>
    <Field x={210} y={368} w={166} label="Öncelik" value={PRIORITIES.find(x=>x.value===fields.priority)?.label??''}
      onPress={()=>setPicker('priority')}/>
    <T y={457} size={12} weight="medium" col={C.soft}>Etiketler · İsteğe bağlı</T>
    <ChoiceRow y={471} items={LABELS} selected={fields.labels} onChange={name=>{
      const label=name as Label;
      set('labels',fields.labels.includes(label)?fields.labels.filter(x=>x!==label):[...fields.labels,label]);
    }}/>
    <Field y={540} h={49} label="Not · İsteğe bağlı" value={fields.note} onChange={v=>set('note',v)}
      placeholder="Görevle ilgili bir not ekle" multiline maxLength={2000}/>
    <Hit x={24} y={618} w={352} h={46} label="Dosya eki ekle" action={()=>void act(selectAttachments,files=>setPicked(old=>[...old,...files]))}>
      <I x={12} y={19} name="paperclip" size={17} col={C.soft}/>
      <T x={31} y={24} size={14} weight="medium">{picked.length?picked.length+' dosya seçildi':'Dosya eki ekle'}</T>
    </Hit>
    <Action y={714} h={50} title={task?'Değişiklikleri kaydet':'Görevi ekle'} disabled={busy||!fields.title.trim()||!project}
      onPress={()=>void commit()}/>
    <DatePicker visible={picker==='date'} value={fields.dueOn} close={()=>setPicker(null)} onChange={s=>set('dueOn',s)}/>
    <ProjectPicker visible={picker==='project'} projects={data.projects.filter(p=>p.archivedAt===null)} selected={fields.projectId}
      close={()=>setPicker(null)} onSelect={id=>set('projectId',id)}/>
    <Sheet visible={picker==='priority'} height={252} onClose={()=>setPicker(null)}>
      <Section y={52} title="Öncelik"/>
      {PRIORITIES.map((p,i)=><Hit key={p.value} x={24} y={69+i*52} w={352} h={48} label={p.label}
        role="checkbox" selected={p.value===fields.priority} action={()=>{set('priority',p.value);setPicker(null);}}>
        <T x={0} y={29} size={15} weight="medium">{p.label}</T>
        {p.value===fields.priority&&<I x={342} y={24} name="check" size={18} col={C.green}/>}
        <Line x={0} end={352} y={48}/>
      </Hit>)}
    </Sheet>
  </Frame>;
}

export function TaskPage({task,nav}:{task:Task;nav:Nav}){
  const data=useData(),{unit}=useDesign();
  const project=data.projects.find(p=>p.id===task.projectId);
  const steps=data.steps.filter(s=>s.taskId===task.id);
  const media=data.media.filter(m=>m.taskId===task.id);
  const done=task.status==='done',locked=project?.archivedAt!==null, stepsDone=steps.filter(s=>s.done).length;
  const [panel,setPanel]=useState<'menu'|'delete'|'step'|'date'|null>(null);
  const [stepValue,setStepValue]=useState('');
  const [activeFile,setActiveFile]=useState<string|null>(null);
  const isDemo=__DEV__&&task.id==='film-cards'&&!media.length;
  const base=done?421:390,rhythm=done?36:38;
  const increase=(steps.length-(done?3:4))*rhythm;
  const attachY=done?565+increase:667+increase;
  const entry=done?584+increase:687+increase;
  const rows=media.length||(isDemo?1:0);
  const footer=Math.max(714,entry+(rows?rows*70+34:0));
  const pad=done&&rows===1?0:Math.max(0,footer-714);
  const h=790+pad;
  const mediaItem=media.find(m=>m.id===activeFile);
  async function upload(){
    const files=await selectAttachments();
    for(const file of files)await storeMedia(file,task.projectId,'attachment',task.id);
  }
  function changeStatus(status:Status){if(!locked)void act(()=>setStatus(task.id,status));}
  function deleteTask(){
    void act(async()=>{
      await removeTask(task.id);
      for(const file of media) removeLocalFile(file.file);
    },()=>{setPanel(null);nav.back();});
  }

  return <Frame bodyHeight={h}>
    <Top title="Görev" back={nav.back} right={locked?undefined:{icon:'more',label:'Görev seçenekleri',action:()=>setPanel('menu')}}
      right2={done||locked?undefined:{icon:'edit',label:'Görevi düzenle',action:()=>nav.open('edit-task',{id:task.id})}}/>
    <I x={33} y={104} name="projects" size={15} col={C.dim}/>
    <T x={47} y={109} w={324} size={13} weight="medium" col={C.soft}>{project?.name}</T>
    <Heading title={task.title} y={done?151:154} size={task.title.length>20?30:done?34:38}/>
    <TagRow y={done?169:170} labels={task.labels}/>
    {done&&task.completedAt!==null?<Hit x={24} y={215} w={352} h={65} label="Tamamlandı" action={()=>!locked&&setPanel('menu')}>
      <Box x={0} y={0} w={352} h={65} r={9} fill={C.greenBg} stroke="#2D4438"/>
      <StateMark x={20} y={32} size={18} state="done"/>
      <T x={38} y={28} size={14} weight="semi" col={C.green}>Tamamlandı</T>
      <T x={38} y={48} size={12} weight="mono" col={C.green}>{fullDate(task.completedAt)}, {clockTime(task.completedAt)}</T>
    </Hit>:<>
      <Segments y={209} items={STATUSES.map(x=>x.label)} active={STATUSES.findIndex(x=>x.value===task.status)} onChange={i=>changeStatus(STATUSES[i]!.value)}/>
      <Line y={266}/>
      <Hit x={24} y={275} w={168} h={47} label="Son tarihi değiştir" action={()=>!locked&&setPanel('date')}>
        <I x={10} y={19} name="today" size={18} col={C.soft}/>
        <T x={27} y={16} size={11} weight="medium" col={C.dim}>Son tarih</T>
        <T x={27} y={36} w={135} size={14} weight="medium">{task.dueOn?fullDate(fromDay(task.dueOn)).replace(/ \d{4}$/,''):'—'}</T>
      </Hit>
      <I x={217} y={294} name="flag" size={18} col={C.soft}/>
      <T x={234} y={291} size={11} weight="medium" col={C.dim}>Öncelik</T>
      <T x={234} y={311} size={14} weight="medium">{PRIORITIES.find(p=>p.value===task.priority)?.label}</T>
      <Line y={328}/>
    </>}
    {done&&<>
      <T y={318} size={13} weight="semi">Açıklama</T>
      <T y={343} w={352} size={14} col={C.soft}>{task.note||'—'}</T>
      <Line y={363}/>
    </>}
    <Section title="Kontrol listesi" y={done?395:362} meta={stepsDone+' / '+steps.length}/>
    <Progress y={done?410:377} value={steps.length?stepsDone/steps.length:0} col={C.green}/>
    {steps.map((step,i)=><Hit x={24} y={base+i*rhythm} w={352} h={rhythm} key={step.id} label={step.title} role="checkbox"
      selected={!!step.done} action={()=>{if(!locked)void act(()=>toggleStep(step.id));}}>
      <StateMark x={11} y={18} state={step.done?'done':'todo'} size={16}/>
      <T x={31} y={23} w={311} col={step.done?C.soft:C.white} size={14} weight="medium">{step.title}</T>
      <Line x={0} end={352} y={rhythm-1}/>
    </Hit>)}
    {!done&&<>
      {!locked&&<Hit x={24} y={536+increase} w={160} h={47} label="Adım ekle" action={()=>{setStepValue('');setPanel('step');}}>
        <I x={9} y={24} name="plus" size={16} col={C.soft}/>
        <T x={26} y={29} size={13} col={C.soft} weight="medium">Adım ekle</T>
      </Hit>}
      <T y={603+increase} size={13} weight="semi">Not</T>
      <T y={623+increase} w={352} size={13} col={C.soft}>{task.note||'—'}</T>
    </>}
    {done?<><I x={35} y={attachY-5} name="paperclip" size={19} col={C.dim}/>
      <T x={53} y={attachY} size={17} weight="semi">Ekler</T>
      <IconButton x={358} y={attachY-4} icon="plus" size={20} label="Dosya eki ekle" onPress={()=>void act(upload)}/>
    </>:<Hit x={24} y={attachY-29} w={352} h={47} label="Dosya eki ekle" action={()=>void act(upload)}>
      <I x={10} y={24} name="paperclip" size={17} col={C.soft}/>
      <T x={28} y={29} size={13} weight="medium" col={C.soft}>Dosya eki ekle</T>
    </Hit>}
    {(isDemo?[null]:media).map((m,i)=><Hit x={24} y={entry+i*70} w={352} h={63} key={m?.id??'demo-file'}
      label={m?.name??'film-kartlari.png'} action={()=>m?setActiveFile(m.id):Alert.alert('film-kartlari.png','324 KB')}>
      <Box x={0} y={0} w={352} h={63} r={8} fill={C.surface} stroke={C.line}/>
      <At x={8} y={11} w={46} h={42} style={{backgroundColor:C.raised,borderRadius:unit(6),overflow:'hidden'}}>
        {!m||m.mime.startsWith('image/')?<Image source={m?{uri:mediaSource(m)}:require('../assets/demo/film-cards.png')}
          style={{width:'100%',height:'100%'}} contentFit="cover"/>:<I x={23} y={21} name="paperclip" size={19} col={C.soft}/>}
      </At>
      <T x={66} y={26} w={239} size={14} weight="medium">{m?.name??'film-kartlari.png'}</T>
      <T x={66} y={48} size={11} weight="mono" col={C.dim}>{m?formatBytes(m.size):'324 KB'}</T>
      <I x={329} y={31} name="more" size={19} col={C.soft}/>
    </Hit>)}
    {!locked&&(done?<>
      <Action y={714+pad} w={287} h={50} title="Düzenle" style="secondary" onPress={()=>nav.open('edit-task',{id:task.id})}/>
      <Hit x={324} y={714+pad} w={52} h={50} label="Görevi sil" action={()=>setPanel('delete')}>
        <Box x={0} y={0} w={52} h={50} r={9} fill={C.surface} stroke={C.line}/>
        <I x={26} y={25} name="trash" size={21}/>
      </Hit>
    </>:<Action y={714+pad} h={50} title="Tamamla" icon="check" onPress={()=>changeStatus('done')}/>)}
    <DatePicker visible={panel==='date'} value={task.dueOn} close={()=>setPanel(null)}
      onChange={due=>void act(()=>saveTask({...task,dueOn:due},task.id))}/>
    <Sheet visible={panel==='menu'} height={320} onClose={()=>setPanel(null)}>
      <Section title="Görev seçenekleri" y={51}/>
      <MenuRow y={66} title="Düzenle" icon="edit" onPress={()=>{setPanel(null);nav.open('edit-task',{id:task.id});}}/>
      <MenuRow y={122} title={done?'Yeniden aç':'Tamamla'} icon="check" onPress={()=>{setPanel(null);changeStatus(done?'todo':'done');}}/>
      <MenuRow y={178} title="Görevi sil" icon="trash" onPress={()=>setPanel('delete')}/>
    </Sheet>
    <Sheet visible={panel==='delete'} height={323} onClose={()=>setPanel(null)}>
      <I x={36} y={55} name="trash" size={20} col={C.soft}/>
      <T x={55} y={63} size={24} weight="semi">Görev silinsin mi?</T>
      <T y={99} w={352} size={15} weight="medium">{task.title}</T>
      <T y={126} w={352} size={13} col={C.soft}>Görev, kontrol listesi ve dosya eki silinecek.</T>
      <Action y={188} h={50} title="Görevi sil" onPress={deleteTask}/>
      <Action y={244} h={48} title="Vazgeç" style="secondary" onPress={()=>setPanel(null)}/>
    </Sheet>
    <Sheet visible={panel==='step'} height={245} onClose={()=>setPanel(null)}>
      <Section title="Adım ekle" y={54}/>
      <Field y={94} label="Kontrol listesi adımı" value={stepValue} onChange={setStepValue} maxLength={120}/>
      <Action y={178} title="Adımı ekle" disabled={!stepValue.trim()}
        onPress={()=>void act(()=>addStep(task.id,stepValue),()=>setPanel(null))}/>
    </Sheet>
    <Sheet visible={!!mediaItem} height={256} onClose={()=>setActiveFile(null)}>
      {mediaItem&&<>
        <T y={51} w={352} size={19} weight="semi">{mediaItem.name}</T>
        <T y={75} w={350} size={12} weight="mono" col={C.dim}>{formatBytes(mediaItem.size)}</T>
        <MenuRow y={102} icon="up-right" title="Dosyayı aç / paylaş" onPress={()=>void act(()=>openAttachment(mediaItem))}/>
        <MenuRow y={158} icon="trash" title="Eki kaldır" onPress={()=>void act(()=>deleteMedia(mediaItem),()=>setActiveFile(null))}/>
      </>}
    </Sheet>
  </Frame>;
}
