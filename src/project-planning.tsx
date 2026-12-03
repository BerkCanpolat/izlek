import { useState, type ReactNode } from 'react';
import { Alert, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { removeMilestone, removeTemplate, saveMilestone, saveNextTask } from './db';
import type { Milestone, Project, Task } from './model';
import type { Nav } from './navigation';
import { act, useData } from './state';
import { Action, Box, C, Field, Frame, Heading, Hit, I, IconButton, Line, Progress, Section, StateMark, T, Top, useDesign } from './ui';

export function ProjectPlanning({project,tasks,nav}:{
  project:Project;tasks:Task[];nav:Nav;
}){
  const data=useData(),{unit}=useDesign();
  const next=tasks.find(t=>t.id===data.nextTasks[project.id]&&t.status!=='done');
  const blocked=tasks.filter(t=>t.status!=='done'&&t.blocker);
  const milestones=data.milestones.filter(m=>m.projectId===project.id);
  const firstOpen=milestones.find(m=>m.taskIds.length===0||tasks.some(t=>t.status!=='done'&&m.taskIds.includes(t.id)))??milestones[0];
  const done=firstOpen?tasks.filter(t=>t.status==='done'&&firstOpen.taskIds.includes(t.id)).length:0;
  const nextY=34+(blocked.length?52:0);
  const releaseY=nextY+75;
  return <View style={{marginTop:unit(15),height:unit(releaseY+59)}}>
    <Line y={0}/>
    <Section y={25} title="Sıradaki adım"/>
    {!!blocked.length&&<Hit x={24} y={36} w={352} h={44} label={blocked.length+' görev engel bekliyor'} action={()=>{
      if(blocked.length===1)nav.open('task',{id:blocked[0]!.id});
      else nav.open('blocked-tasks',{id:project.id});
    }}>
      <Box x={0} y={0} w={352} h={44} r={8} fill={C.dangerBg} stroke={C.dangerLine}/>
      <I x={16} y={22} name="flag" size={15} col={C.danger}/>
      <T x={30} w={296} y={26} size={13} col={C.danger}>
        {blocked.length===1?blocked[0]!.title+' · Engel var':blocked.length+' görev engel bekliyor'}
      </T>
      <I x={337} y={22} name="right" size={14} col={C.danger}/>
    </Hit>}
    <Hit x={24} y={nextY+5} w={next?262:352} h={47} label={next?.title??'Sıradaki görevi seç'}
      action={()=>next?nav.open('task',{id:next.id}):nav.open('next-task',{id:project.id})}>
      <I x={11} y={23} name={next?'pin':'plus'} size={17} col={C.soft}/>
      <T x={29} y={28} w={next?215:290} size={14} weight="medium" col={next?C.white:C.soft}>{next?.title??'Sıradaki görevi seç'}</T>
      {!next&&<I x={342} y={23} name="right" size={16} col={C.dim}/>}
    </Hit>
    {next&&<Hit x={288} y={nextY+5} w={88} h={47} label="Sıradaki görevi değiştir" action={()=>nav.open('next-task',{id:project.id})}>
      <T x={0} y={28} w={88} align="right" size={12} col={C.soft}>Değiştir</T>
    </Hit>}
    <Line y={releaseY-12}/>
    <Hit x={24} y={releaseY} w={352} h={57} label="Sürüm hedefleri" action={()=>nav.open('milestones',{id:project.id})}>
      <I x={11} y={18} name="target" size={20} col={C.soft}/>
      <T x={32} y={22} size={15} weight="semi">Sürüm hedefleri</T>
      <T x={32} y={43} w={288} size={12} col={C.dim}>
        {firstOpen?firstOpen.name+' · '+done+' / '+firstOpen.taskIds.length+' görev':'İlk APK gibi bir hedef oluştur'}
      </T>
      <I x={341} y={19} name="right" size={16} col={C.dim}/>
    </Hit>
  </View>;
}

function PlanningFrame({nav,title,height,children,subtitle}:{
  nav:Nav;title:string;height:number;children:ReactNode;subtitle?:string;
}){
  return <Frame bodyHeight={Math.max(500,height)} keyboardShouldPersistTaps="always">
    <Top back={nav.back}/>
    <Heading title={title} subtitle={subtitle} y={116} size={36}/>
    {children}
  </Frame>;
}

export function NextTaskPicker({project,nav,blocked=false}:{project:Project;nav:Nav;blocked?:boolean}){
  const data=useData();
  const tasks=data.tasks.filter(t=>t.projectId===project.id&&t.status!=='done'&&(!blocked||!!t.blocker));
  const current=data.nextTasks[project.id];
  const save=(taskId:string|null)=>void act(()=>saveNextTask(project.id,taskId),nav.back);
  return <PlanningFrame nav={nav} title={blocked?"Engel bekleyen işler":"Sıradaki görev"} subtitle={project.name} height={289+tasks.length*55}>
    <T y={185} w={352} lines={2} size={13} col={C.soft}>
      {blocked?'Notunu incelemek için görev seç.':'Projeye döndüğünde ilk görmek istediğin görevi seç.'}
    </T>
    {!tasks.length&&<T y={238} w={352} col={C.dim}>{blocked?'Engel bekleyen iş yok.':'Bu projede açık görev yok.'}</T>}
    {tasks.map((task,i)=><Hit key={task.id} x={24} y={209+i*55} w={352} h={55} label={task.title}
      role={blocked?'button':'checkbox'} selected={blocked?undefined:task.id===current}
      action={()=>blocked?nav.open('task',{id:task.id}):save(task.id)}>
      <StateMark x={12} y={26} state={task.status}/>
      <T x={32} y={blocked?22:31} w={299} size={14} weight="medium">{task.title}</T>
      {blocked&&<T x={32} y={41} w={299} size={12} col={C.danger}>{task.blocker}</T>}
      {!blocked&&task.id===current&&<I x={339} y={26} name="check" size={19} col={C.green}/>}
      <Line x={0} end={352} y={54}/>
    </Hit>)}
    {!blocked&&!!current&&<Action y={233+tasks.length*55} title="Sıradaki seçimi kaldır" style="secondary" onPress={()=>save(null)}/>}
  </PlanningFrame>;
}

export function Milestones({project,nav}:{project:Project;nav:Nav}){
  const data=useData();
  const locked=project.archivedAt!==null;
  const milestones=data.milestones.filter(m=>m.projectId===project.id);
  const done=new Set(data.tasks.filter(t=>t.projectId===project.id&&t.status==='done').map(t=>t.id));
  return <PlanningFrame nav={nav} title="Sürüm hedefleri" subtitle={project.name} height={294+milestones.length*87}>
    {!milestones.length&&<T y={202} w={352} lines={2} size={14} col={C.soft}>
      {locked?'Bu projenin kayıtlı sürüm hedefi yok.':'Bir sürümde bitmesi gereken görevleri bir araya getir.'}
    </T>}
    {milestones.map((m,i)=>{
      const count=m.taskIds.filter(id=>done.has(id)).length;
      const complete=!!m.taskIds.length&&count===m.taskIds.length;
      return <Hit key={m.id} x={24} y={171+i*87} w={352} h={76} label={m.name+', '+count+' / '+m.taskIds.length+' görev'}
        action={()=>nav.open('milestone',{id:project.id,milestoneId:m.id})}>
        <Box x={0} y={0} w={352} h={76} r={9} fill={C.surface} stroke={complete?'#2B4035':C.line}/>
        <T x={12} w={229} y={26} size={16} weight="semi" col={complete?C.green:C.white}>{m.name}</T>
        <T x={238} w={82} y={25} align="right" size={12} weight="mono" col={complete?C.green:C.soft}>{count} / {m.taskIds.length}</T>
        <I x={337} y={22} name="right" size={15} col={C.dim}/>
        <Progress x={12} y={51} w={328} value={m.taskIds.length?count/m.taskIds.length:0} col={C.green} height={4}/>
      </Hit>;
    })}
    {!locked&&<Action y={milestones.length?177+milestones.length*87:235} title="Sürüm hedefi ekle" icon="plus"
      onPress={()=>nav.open('milestone',{id:project.id})}/>}
  </PlanningFrame>;
}

export function MilestoneDetail({project,milestone,nav}:{project:Project;milestone:Milestone;nav:Nav}){
  const data=useData();
  const ids=new Set(milestone.taskIds);
  const tasks=data.tasks.filter(task=>task.projectId===project.id&&ids.has(task.id))
    .sort((a,b)=>Number(a.status==='done')-Number(b.status==='done'));
  const done=tasks.filter(task=>task.status==='done').length;
  return <PlanningFrame nav={nav} title={milestone.name} subtitle={project.name} height={390+tasks.length*55}>
    {project.archivedAt===null&&<IconButton x={372} y={63} icon="edit" label="Hedefi düzenle" onPress={()=>
      nav.open('milestone',{id:project.id,milestoneId:milestone.id,edit:'1'})}/>}
    <Section y={194} title={done+' / '+tasks.length+' tamamlandı'} meta={tasks.length-done+' kalan'}/>
    <Progress y={213} value={tasks.length?done/tasks.length:0} col={C.green} height={5}/>
    {!tasks.length&&<T y={263} w={352} col={C.dim}>Bu hedefe görev eklenmemiş.</T>}
    {tasks.map((task,i)=><Hit key={task.id} x={24} y={233+i*55} w={352} h={55} label={task.title}
      action={()=>nav.open('task',{id:task.id})}>
      <StateMark x={12} y={26} state={task.status}/>
      <T x={32} y={31} w={289} size={14} weight="medium">{task.title}</T>
      <I x={339} y={26} name="right" size={15} col={C.dim}/>
      <Line x={0} end={352} y={54}/>
    </Hit>)}
    <Action y={Math.max(296,253+tasks.length*55)} title="Sürüm README’sini hazırla" icon="download"
      style="secondary" onPress={()=>nav.open('readme',{id:project.id,milestoneId:milestone.id})}/>
  </PlanningFrame>;
}

export function MilestoneEditor({project,milestone,nav}:{project:Project;milestone?:Milestone;nav:Nav}){
  const data=useData();
  const [name,setName]=useState(milestone?.name??'');
  const [selected,setSelected]=useState<string[]>(milestone?.taskIds??[]);
  const [busy,setBusy]=useState(false);
  const locked=project.archivedAt!==null;
  const tasks=data.tasks.filter(t=>t.projectId===project.id&&(!locked||selected.includes(t.id)));
  const done=tasks.filter(t=>selected.includes(t.id)&&t.status==='done').length;
  function toggle(id:string){setSelected(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);}
  async function commit(){
    if(busy||!name.trim())return;
    setBusy(true);
    await act(()=>saveMilestone(project.id,name,selected,milestone?.id),nav.back);
    setBusy(false);
  }

  return <PlanningFrame nav={nav} title={locked?milestone?.name??'Sürüm hedefi':milestone?'Hedefi düzenle':'Yeni sürüm hedefi'} subtitle={project.name}
    height={369+tasks.length*55+(milestone&&!locked?54:0)}>
    {!locked&&<Field y={170} label="Sürüm adı" value={name} onChange={setName} placeholder="Örn. İlk APK" maxLength={80}/>}
    <Section y={locked?188:271} title={locked?'Görevler':'Bu sürümün görevleri'}
      meta={locked?done+' / '+tasks.length+' tamamlandı':selected.length+' seçili'}/>
    {!tasks.length&&<T y={locked?226:307} w={352} size={13} col={C.dim}>Bu görünümde görev yok.</T>}
    {tasks.map((task,i)=><Hit key={task.id} x={24} y={(locked?204:285)+i*55} w={352} h={55} label={task.title}
      role={locked?'button':'checkbox'} selected={locked?undefined:selected.includes(task.id)}
      action={()=>locked?nav.open('task',{id:task.id}):toggle(task.id)}>
      <StateMark x={11} y={25} state={task.status}/>
      <T x={31} y={30} w={285} size={14} weight="medium">{task.title}</T>
      {!locked&&<>
        <Box x={330} y={14} w={21} h={21} r={5} fill={selected.includes(task.id)?C.white:C.surface} stroke={C.line}/>
        {selected.includes(task.id)&&<I x={340.5} y={24.5} name="check" size={16} col={C.ink}/>}
      </>}
      <Line x={0} end={352} y={54}/>
    </Hit>)}
    {!locked&&<Action y={Math.max(325,300+tasks.length*55)} title="Hedefi kaydet" onPress={()=>void commit()} disabled={busy||!name.trim()}/>}
    {milestone&&!locked&&<Hit x={24} y={Math.max(377,352+tasks.length*55)} w={352} h={44} label="Hedefi sil" action={()=>{
      Alert.alert('Sürüm hedefi silinsin mi?','Bu hedefe bağlı görevler projende kalır.',[
        {text:'Vazgeç',style:'cancel'},
        {text:'Hedefi sil',style:'destructive',onPress:()=>void act(()=>removeMilestone(milestone.id,project.id),nav.returnToMilestones)},
      ]);
    }}><T x={0} y={28} w={352} align="center" size={13} weight="medium" col={C.danger}>Hedefi sil</T></Hit>}
  </PlanningFrame>;
}

export function Templates({nav}:{nav:Nav}){
  const {templates}=useData();
  const {unit}=useDesign();
  return <PlanningFrame nav={nav} title="Proje şablonları" height={235+templates.length*75}>
    {templates.length===0&&<T y={170} w={352} lines={3} size={14} col={C.soft}>
      Şablon oluşturmak için bir projenin seçeneklerinden Şablon olarak kaydet’i seç.
    </T>}
    {templates.map((template,i)=><Animated.View key={template.id} entering={FadeIn.duration(160)}
      style={{position:'absolute',top:unit(148+i*75),width:'100%',height:unit(71)}}>
      <Box x={24} y={0} w={352} h={66} r={9} fill={C.surface} stroke={C.line}/>
      <Hit x={24} y={0} w={300} h={66} label={template.name+' şablonundan proje oluştur'}
        action={()=>nav.replace('new-project',{templateId:template.id})}>
        <I x={20} y={31} name="note" size={20} col={C.soft}/>
        <T x={41} y={28} w={248} size={16} weight="semi">{template.name}</T>
        <T x={41} y={49} w={246} size={12} col={C.dim}>{template.tech.length} teknoloji · {template.tasks.length} görev</T>
      </Hit>
      <IconButton x={350} y={32} icon="trash" label={template.name+' şablonunu sil'} size={18} col={C.dim} onPress={()=>{
        Alert.alert('Şablon silinsin mi?',template.name,[
          {text:'Vazgeç',style:'cancel'},
          {text:'Şablonu sil',style:'destructive',onPress:()=>void act(()=>removeTemplate(template.id))},
        ]);
      }}/>
    </Animated.View>)}
  </PlanningFrame>;
}
