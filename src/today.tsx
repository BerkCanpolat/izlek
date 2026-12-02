import { useEffect, useMemo, useRef, useState } from 'react';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { setStatus, undoStatus } from './db';
import type { Nav } from './navigation';
import { dayId, dayMonth, days, shortDate, todayTasks, type Task } from './model';
import { act, useData } from './state';
import {
  Action, At, Box, C, dueText, Frame, Heading, Hit, IconButton, Line, Logo, Progress,
  SearchBox, Section, T, TaskRow, useDesign,
} from './ui';

export function Today({nav}:{nav:Nav}) {
  const data=useData(),{unit}=useDesign();
  const [search,setSearch]=useState(false);
  const [query,setQuery]=useState('');
  const [undo,setUndo]=useState<Task|null>(null);
  const closeUndo=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const date=new Date(), today=dayId(date), tomorrow=dayId(days(date,1));
  const active=useMemo(()=>new Map(data.projects.filter(p=>p.archivedAt===null).map(p=>[p.id,p])),[data.projects]);
  const candidates=useMemo(()=>data.tasks.filter(t=>active.has(t.projectId)),[data.tasks,active]);
  const all=useMemo(()=>todayTasks(candidates,today),[candidates,today]);
  const completed=all.filter(t=>t.status==='done').length;
  const typed=query.trim().toLocaleLowerCase('tr');
  const tasks=search?candidates.filter(t=>[t.title,t.note,active.get(t.projectId)?.name].join(' ').toLocaleLowerCase('tr').includes(typed)):all;
  const next=candidates.filter(t=>t.status!=='done'&&t.dueOn===tomorrow);
  const day=(new Intl.DateTimeFormat('tr-TR',{weekday:'long'}).format(date)).toLocaleUpperCase('tr');
  const fraction=all.length?completed/all.length:0;
  const bars=Math.max(1,Math.min(5,all.length||5));
  const segment=360/bars;
  const upcoming=Math.max(351,315+tasks.length*55);
  const content=Math.max(748,upcoming+(search?0:Math.max(1,next.length)*55)+103);
  const button=content-66;

  useEffect(()=>()=>clearTimeout(closeUndo.current),[]);
  function complete(task:Task) {
    const target=task.status==='done'?'todo':'done';
    void act(()=>setStatus(task.id,target),()=>{
      clearTimeout(closeUndo.current);
      setUndo(target==='done'?task:null);
      if(target==='done')closeUndo.current=setTimeout(()=>setUndo(null),4500);
    });
  }

  function add() {
    if(data.projects.some(p=>p.archivedAt===null))nav.open('new-task');
    else nav.open('new-project');
  }

  return <Frame nav="today" goTab={nav.goTab} bodyHeight={content}>
    <At x={24} y={48}><Logo/></At>
    <T x={59} y={68} size={22} weight="semi">İzlek</T>
    <IconButton x={324} y={61} icon="search" label="Görev ara" onPress={()=>{setSearch(v=>!v);setQuery('');}} col={C.soft}/>
    <IconButton x={371} y={61} icon="sliders" label="Ayarlar ve yerel yedek" onPress={()=>nav.open('backup')} col={C.soft}/>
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
      <Section title="Yaklaşan" y={upcoming+9} meta="Yarın"/>
      {next.map((task,i)=><TaskRow y={upcoming+15+i*55} task={task} key={task.id} project={active.get(task.projectId)?.name??''}
        meta={shortDate(days(date,1))} divider={false} onOpen={()=>nav.open('task',{id:task.id})} onCheck={()=>complete(task)}/>)}
      {!next.length&&<T y={upcoming+43} col={C.dim}>Yaklaşan görev yok.</T>}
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
  </Frame>;
}

