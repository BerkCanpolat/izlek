import { useEffect, useMemo, useRef, useState } from 'react';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { saveTask, setDue, setStatus, undoStatus } from './db';
import { DatePicker, ProjectPicker } from './fields';
import type { Nav } from './navigation';
import { dayId, dayMonth, days, fromDay, overdueTasks, shortDate, todayTasks, type Project, type Task } from './model';
import { taskSound } from './native-experience';
import { useNotice } from './project-notice';
import { act, useData } from './state';
import {
  Action, At, Box, C, dueText, Field, Frame, Heading, Hit, I, IconButton, Line, Logo, Progress,
  SearchBox, Section, Sheet, StateMark, T, TaskRow, useDesign,
} from './ui';

export function Today({nav}:{nav:Nav}) {
  const data=useData(),{unit}=useDesign(),notice=useNotice();
  const [search,setSearch]=useState(false);
  const [query,setQuery]=useState('');
  const [reschedule,setReschedule]=useState<Task>();
  const [quick,setQuick]=useState(false);
  const [undo,setUndo]=useState<Task|null>(null);
  const closeUndo=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const date=new Date(), today=dayId(date), tomorrow=dayId(days(date,1));
  const active=useMemo(()=>new Map(data.projects.filter(p=>p.archivedAt===null).map(p=>[p.id,p])),[data.projects]);
  const candidates=useMemo(()=>data.tasks.filter(t=>active.has(t.projectId)),[data.tasks,active]);
  const all=useMemo(()=>todayTasks(candidates,today),[candidates,today]);
  const completed=all.filter(t=>t.status==='done').length;
  const typed=query.trim().toLocaleLowerCase('tr');
  const tasks=search?candidates.filter(t=>[t.title,t.note,t.blocker,active.get(t.projectId)?.name].join(' ').toLocaleLowerCase('tr').includes(typed)):all;
  const next=candidates.filter(t=>t.status!=='done'&&t.dueOn===tomorrow);
  const day=(new Intl.DateTimeFormat('tr-TR',{weekday:'long'}).format(date)).toLocaleUpperCase('tr');
  const fraction=all.length?completed/all.length:0;
  const bars=Math.max(1,Math.min(5,all.length||5));
  const segment=360/bars;
  const overdue=useMemo(()=>overdueTasks(candidates,today),[candidates,today]);
  const overdueTop=Math.max(351,320+tasks.length*55);
  const upcoming=overdueTop+(overdue.length?37+overdue.length*55:0);
  const {resume,suggestions,recentProject}=useMemo(()=>{
    const open=candidates.filter(task=>task.status!=='done');
    const latestTask=candidates.reduce<Task|undefined>((saved,task)=>!saved||task.createdAt>saved.createdAt?task:saved,undefined);
    const latestProject=[...active.values()].reduce<Project|undefined>((saved,project)=>
      !saved||project.createdAt>saved.createdAt?project:saved,undefined);
    const recentProject=latestTask&&latestTask.createdAt>(latestProject?.createdAt??0)?latestTask.projectId:latestProject?.id;
    const nextIds=new Set(Object.values(data.nextTasks));
    const pinned=open.find(task=>nextIds.has(task.id));
    const doingIds=new Set(open.filter(task=>task.status==='doing').map(task=>task.id));
    const started=data.activities.find(event=>event.type==='started'&&event.taskId!==null&&doingIds.has(event.taskId));
    const preferred=pinned??open.find(task=>task.id===started?.taskId)??open.find(task=>task.status==='doing');
    return {
      resume:preferred,
      recentProject,
      suggestions:open.filter(task=>task.dueOn===null&&task.id!==preferred?.id).slice(0,3),
    };
  },[active,candidates,data.nextTasks,data.activities]);
  const extraTop=upcoming+Math.max(1,next.length)*55+38;
  const suggestionTop=extraTop+(resume?103:0);
  const hasSuggestions=!all.some(task=>task.status!=='done')&&suggestions.length>0;
  const end=(resume||hasSuggestions)?suggestionTop+(hasSuggestions?35+suggestions.length*54:0):extraTop-38;
  const content=Math.max(748,(search?overdueTop:end)+103);
  const button=content-66;

  useEffect(()=>()=>clearTimeout(closeUndo.current),[]);
  function complete(task:Task) {
    const target=task.status==='done'?'todo':'done';
    void act(()=>setStatus(task.id,target),changed=>{
      if(changed)taskSound(target==='done'?'done':'move');
      clearTimeout(closeUndo.current);
      setUndo(target==='done'?task:null);
      if(target==='done')closeUndo.current=setTimeout(()=>setUndo(null),4500);
    });
  }

  function add() {
    if(active.size)setQuick(true);
    else nav.open('new-project');
  }

  return <Frame nav="today" goTab={nav.goTab} bodyHeight={content}>
    <At x={24} y={48}><Logo/></At>
    <T x={59} y={68} size={22} weight="semi">İzlek</T>
    <IconButton x={324} y={61} icon="search" label="Görev ara" onPress={()=>{setSearch(v=>!v);setQuery('');}} col={C.soft}/>
    <IconButton x={371} y={61} icon="sliders" label="Ayarlar" onPress={()=>nav.open('experience')} col={C.soft}/>
    <Line y={86}/>
    {search?<SearchBox y={116} value={query} onChange={setQuery} placeholder="Görev ara"/>:<>
      <T x={25} y={113} weight="mono" size={11} col={C.dim} tracking={.25}>{dayMonth(date).toLocaleUpperCase('tr')}  /  {day}</T>
      <Heading title="Bugün" y={162} size={47}/>
      <T x={23} y={225} size={63} weight="semi">{completed}</T>
      <T x={completed>=10?102:68} y={224} size={29} weight="medium" col={C.dim}>/ {all.length}</T>
      <T x={196} w={180} y={220} align="right" size={14} weight="medium" col={C.soft}>Görev tamamlandı</T>
      {Array.from({length:bars},(_,i)=><Progress key={i} x={24+i*segment} y={243} w={segment-8}
        value={Math.min(1,Math.max(0,fraction*bars-i))} col={C.green} height={5}/>)}
    </>}
    <Section title={search?'Arama sonuçları':'Görevler'} y={289}/>
    {tasks.map((task,i)=><TaskRow y={300+i*55} key={task.id} task={task} project={active.get(task.projectId)?.name??''}
      meta={task.status==='done'?undefined:dueText(task,today)}
      onOpen={()=>nav.open('task',{id:task.id})} onCheck={()=>complete(task)}/>)}
    {!tasks.length&&<T y={333} w={350} col={C.dim}>{search?'Eşleşen görev yok.':'Bugün için planlanan görev yok.'}</T>}
    {!search&&<>
      {!!overdue.length&&<>
        <Section title="Geciken işler" y={overdueTop+9} meta={overdue.length+' görev'} metaColor={C.danger}/>
        {overdue.map((task,i)=><At key={task.id} y={overdueTop+18+i*55} w={400} h={55}>
          <Hit x={12} y={0} w={46} h={53} label={task.title+' görevini tamamla'} role="checkbox"
            selected={false} action={()=>complete(task)}>
            <StateMark x={23} y={25} state={task.status}/>
          </Hit>
          <Hit x={58} y={0} w={190} h={53} label={task.title} action={()=>nav.open('task',{id:task.id})}>
            <T x={0} y={22} w={190} size={14} weight="medium">{task.title}</T>
            <T x={0} y={40} w={190} size={12} col={C.dim}>{active.get(task.projectId)?.name}</T>
          </Hit>
          <Hit x={248} y={0} w={128} h={53} label={task.title+' görevini yeniden planla'} action={()=>setReschedule(task)}>
            <Box x={31} y={8} w={97} h={34} r={8} fill={C.dangerBg} stroke={C.dangerLine}/>
            <I x={49} y={25} name="today" size={14} col={C.danger}/>
            <T x={61} y={30} w={60} size={11} align="center" col={C.danger}>{shortDate(fromDay(task.dueOn!))}</T>
          </Hit>
          <Line y={54}/>
        </At>)}
      </>}
      <Section title="Yaklaşan" y={upcoming+9} meta="Yarın"/>
      {next.map((task,i)=><TaskRow y={upcoming+15+i*55} task={task} key={task.id} project={active.get(task.projectId)?.name??''}
        meta={shortDate(days(date,1))} divider={false} onOpen={()=>nav.open('task',{id:task.id})} onCheck={()=>complete(task)}/>)}
      {!next.length&&<T y={upcoming+43} col={C.dim}>Yaklaşan görev yok.</T>}
      {resume&&<>
        <Section title="Kaldığın yerden devam et" y={extraTop+4}/>
        <Box x={24} y={extraTop+15} w={352} h={69} r={10} fill={C.surface} stroke={C.line}/>
        <Hit x={24} y={extraTop+15} w={293} h={69} label={resume.title} action={()=>nav.open('task',{id:resume.id})}>
          <I x={19} y={29} name="pin" col={C.green} size={17}/>
          <T x={37} y={28} w={245} size={15} weight="semi">{resume.title}</T>
          <T x={37} y={50} w={245} size={12} col={C.dim}>{active.get(resume.projectId)?.name}</T>
        </Hit>
        <Hit x={317} y={extraTop+15} w={59} h={69} label={resume.title+' görevini tamamla'} action={()=>complete(resume)}>
          <StateMark x={28} y={33} size={20} state={resume.status}/>
        </Hit>
      </>}
      {hasSuggestions&&<>
        <Section title="Bugün’e al" y={suggestionTop+4}/>
        {suggestions.map((task,i)=><At y={suggestionTop+16+i*54} w={400} h={54} key={task.id}>
          <Hit x={24} y={0} w={248} h={53} label={task.title} action={()=>nav.open('task',{id:task.id})}>
            <T x={0} y={22} w={241} size={14} weight="medium">{task.title}</T>
            <T x={0} y={41} w={241} size={11.5} col={C.dim}>{active.get(task.projectId)?.name}</T>
          </Hit>
          <Hit x={275} y={0} w={101} h={53} label={task.title+' görevini bugüne al'}
            action={()=>void act(()=>setDue(task.id,today),()=>notice({title:'Görev bugüne alındı',detail:task.title}))}>
            <T x={0} y={32} w={101} align="right" size={12} weight="medium" col={C.green}>Bugün’e al</T>
          </Hit>
          <Line y={53}/>
        </At>)}
      </>}
    </>}
    {!!undo&&<Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(140)}
      style={{position:'absolute',left:unit(24),top:unit(button+1),width:unit(234),height:unit(48)}}>
      <Box x={0} y={0} w={234} h={48} r={9} fill={C.raised} stroke={C.line}/>
      <T x={13} y={29} size={13} weight="medium">Görev tamamlandı</T>
      <Hit x={155} y={0} w={78} h={48} label="Geri al" action={()=>{void act(()=>undoStatus(undo));setUndo(null);}}>
        <T x={0} w={65} y={29} align="right" size={13} weight="semi">Geri al</T>
      </Hit>
    </Animated.View>}
    <Action x={266} y={button} w={110} title="Görev" icon="plus" onPress={add}/>
    {quick&&recentProject&&<QuickTask projects={[...active.values()]} initial={recentProject} today={today}
      close={()=>setQuick(false)} nav={nav}/>}
    <DatePicker visible={!!reschedule} value={reschedule?.dueOn??null} title="Yeniden planla"
      close={()=>setReschedule(undefined)} onChange={date=>{if(reschedule)void act(()=>setDue(reschedule.id,date));}}/>
  </Frame>;
}

function QuickTask({projects,initial,today,close,nav}:{
  projects:Project[];initial:string;today:string;close:()=>void;nav:Nav;
}){
  const notice=useNotice();
  const [name,setName]=useState(''),[projectId,setProject]=useState(initial),[select,setSelect]=useState(false),[busy,setBusy]=useState(false);
  const project=projects.find(item=>item.id===projectId);
  async function add(){
    if(!name.trim()||!project||busy)return;
    setBusy(true);
    await act(()=>saveTask({title:name,projectId,note:'',blocker:'',status:'todo',priority:'normal',labels:[],dueOn:today}),()=>{
      taskSound('created');
      close();
      notice({title:'Görev eklendi',detail:name.trim()});
    });
    setBusy(false);
  }
  if(select)return <ProjectPicker visible projects={projects} selected={projectId} close={()=>setSelect(false)} onSelect={setProject}/>;
  return <Sheet visible height={341} onClose={close}>
    <T y={54} size={23} weight="semi">Hızlı görev ekle</T>
    <Field y={78} label="Görev adı" placeholder="Ne yapacaksın?" value={name} maxLength={120} onChange={setName}/>
    <Field y={159} label="Proje" placeholder="Proje seç" value={project?.name??''} onPress={()=>setSelect(true)}/>
    <Action y={229} h={47} title="Görevi ekle" disabled={busy||!name.trim()||!project} onPress={()=>void add()}/>
    <Hit x={24} y={287} w={352} h={41} label="Görev ayrıntılarını ekle" action={()=>{
      close();
      nav.open('new-task',{projectId,title:name.trim()});
    }}><T x={0} y={26} w={352} size={13} align="center" col={C.soft}>Ayrıntılı görev oluştur</T></Hit>
  </Sheet>;
}
