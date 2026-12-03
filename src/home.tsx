import { Image } from 'expo-image';
import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { starProject } from './db';
import type { Nav } from './navigation';
import { demoCover, demoGallery, mediaSource } from './media';
import { ProjectMenu } from './project-menu';
import { fullDate, type Project, type Task } from './model';
import { act, useData } from './state';
import { technologyById } from './technologies';
import {
  Action, At, Box, Brand, C, Frame, Heading, Hit, I, IconButton, Line, Progress,
  SearchBox, Segments, T, Top, useDesign,
} from './ui';

function activeProjects(projects:Project[]) { return projects.filter(p=>p.archivedAt===null); }

export function StackMarks({ids,y,x=78,size=14}:{ids:string[];y:number;x?:number;size?:number}){
  const known=ids.filter(id=>technologyById.has(id));
  return <>
    {known.slice(0,6).map((id,i)=><At key={id} x={x+i*(size+11)} y={y-size/2}><Brand id={id} size={size}/></At>)}
    {known.length>6&&<T x={x+6*(size+11)} y={y+4} size={11} col={C.soft} weight="mono">+{known.length-6}</T>}
  </>;
}
export function ProjectLine({p,tasks,nav,onOptions}: {p:Project;tasks:Task[];nav:Nav;onOptions:()=>void}) {
  const done=tasks.filter(t=>t.status==='done').length;
  const doing=tasks.filter(t=>t.status==='doing').length;
  const isDone=p.archivedAt!==null;
  const ratio=tasks.length?done/tasks.length:0;
  const color=isDone?C.green:p.color;
  const {unit}=useDesign();
  const height=p.tech.length?88:72;
  return <View style={{height:unit(height)}}>
    <Hit x={0} y={0} w={400} h={height} label={[p.name,...p.tech.map(id=>technologyById.get(id)?.name)].filter(Boolean).join(', ')}
      action={()=>nav.open(isDone?'archive-project':'project',{id:p.id})} onLongPress={onOptions}>
      <Box x={24} y={6} w={40} h={40} r={9} fill={C.raised} stroke={C.line}/>
      <I x={44} y={26} name={p.icon} size={19} col={color}/>
      <T x={77} w={250} y={20} size={17} weight="semi">{p.name}</T>
      {p.tech.length>0&&<StackMarks ids={p.tech} y={38}/>}
      <Progress x={78} y={p.tech.length?51:35} w={298} value={ratio} height={3} col={color}/>
      <T x={78} y={p.tech.length?72:56} size={11} col={C.soft}>{done} / {tasks.length} görev</T>
      <T x={238} w={138} y={p.tech.length?72:56} size={11} weight="medium" col={isDone?C.green:C.dim} align="right">
        {isDone?'Tamamlandı':doing?doing+' görev sürüyor':'Planlandı'}
      </T>
      <Line y={p.tech.length?82:66}/>
    </Hit>
    <IconButton x={361} y={19} size={20} icon="star" filled={!!p.starred} col={p.starred?C.white:C.dim}
      label={p.starred?'Yıldızı kaldır':'Projiyi yıldızla'} onPress={()=>void act(()=>starProject(p))}/>
  </View>;
}

export function Projects({nav}:{nav:Nav}) {
  const data=useData(),{unit,bottom}=useDesign();
  const [menuId,setMenuId]=useState<string>();
  const selected=data.projects.find(p=>p.id===menuId);
  const [filter,setFilter]=useState(0),[search,setSearch]=useState(false),[query,setQuery]=useState('');
  const active=activeProjects(data.projects).length,total=data.projects.length;
  const projects=useMemo(()=>{
    const find=query.trim().toLocaleLowerCase('tr');
    return [...data.projects].filter(p=>(filter===0||(filter===1?p.archivedAt===null:p.archivedAt!==null))
      &&(!search||!find||[p.name,p.description,p.area,...p.tech.map(id=>technologyById.get(id)?.name)].join(' ').toLocaleLowerCase('tr').includes(find)))
      .sort((a,b)=>b.starred-a.starred||Number(a.archivedAt!==null)-Number(b.archivedAt!==null)||
        (b.archivedAt??b.createdAt)-(a.archivedAt??a.createdAt));
  },[data.projects,filter,search,query]);
  const tasksBy=useMemo(()=>{
    const map=new Map<string,Task[]>();
    for(const task of data.tasks){const arr=map.get(task.projectId);if(arr)arr.push(task);else map.set(task.projectId,[task]);}
    return map;
  },[data.tasks]);
  return <Frame nav="projects" goTab={nav.goTab} scroll={false}>
    <Top right2={{icon:'note',label:'Proje şablonları',action:()=>nav.open('templates')}} right={{icon:'search',label:'Proje ara',action:()=>{setSearch(v=>!v);setQuery('');}}}/>
    <Heading title="Projeler" subtitle={filter===2?(total-active)+' tamamlanan proje':total+' proje'} y={117} size={42}/>
    {search&&<SearchBox y={151} value={query} onChange={setQuery} placeholder="Proje ara"/>}
    <Segments y={search?210:151} items={['Tümü  '+total,'Aktif  '+active,'Tamamlanan  '+(total-active)]} active={filter} onChange={setFilter}/>
    <View style={{position:'absolute',top:unit(search?267:208),bottom:unit(70),width:'100%'}}>
      <FlashList data={projects} keyExtractor={p=>p.id} showsVerticalScrollIndicator={false}
        renderItem={({item})=><ProjectLine p={item} tasks={tasksBy.get(item.id)??[]} nav={nav} onOptions={()=>setMenuId(item.id)}/>}
        ListEmptyComponent={<View style={{height:unit(80)}}><T y={28} w={352} col={C.dim}>Bu görünümde proje yok.</T></View>}/>
    </View>
    <View pointerEvents="box-none" style={{position:'absolute',left:0,right:0,bottom:unit(18),height:unit(48)}}>
      <Action x={257} y={0} w={119} title="Proje" icon="plus" onPress={()=>nav.open('new-project')}/>
    </View>
    {selected&&<ProjectMenu key={selected.id} project={selected} nav={nav} onClose={()=>setMenuId(undefined)}/>}
  </Frame>;
}

export function Archive({nav}:{nav:Nav}){
  const data=useData(),{unit}=useDesign();
  const [menuId,setMenuId]=useState<string>();
  const selected=data.projects.find(p=>p.id===menuId);
  const [search,setSearch]=useState(false),[value,setValue]=useState('');
  const projects=useMemo(()=>data.projects.filter(p=>p.archivedAt!==null&&p.name.toLocaleLowerCase('tr').includes(value.trim().toLocaleLowerCase('tr')))
    .sort((a,b)=>b.archivedAt!-a.archivedAt!),[data.projects,value]);
  return <Frame nav="archive" goTab={nav.goTab} scroll={false}>
    <Top right={{icon:'search',label:'Arşivde ara',action:()=>{setSearch(s=>!s);setValue('');}}}/>
    <Heading title="Arşiv" subtitle={projects.length+' tamamlanan proje'} y={123} size={46}/>
    <Line y={173}/>
    {search&&<SearchBox y={185} value={value} onChange={setValue} placeholder="Arşivde ara"/>}
    <View style={{position:'absolute',top:unit(search?250:195),bottom:0,width:'100%'}}>
      <FlashList data={projects} keyExtractor={p=>p.id} showsVerticalScrollIndicator={false}
        renderItem={({item})=>{
          const tasks=data.tasks.filter(t=>t.projectId===item.id);
          const photos=data.media.filter(m=>m.projectId===item.id&&m.kind==='gallery');
          const count=photos.length+demoGallery(item.id).length;
          const cover=photos[0]?{uri:mediaSource(photos[0])}:demoCover(item.id);
          return <View style={{height:unit(132)}}>
            <Hit x={24} y={0} w={352} h={115} label={item.name} action={()=>nav.open('archive-project',{id:item.id})} onLongPress={()=>setMenuId(item.id)}>
              <Box x={0} y={0} w={73} h={100} r={8} fill="#252B28" stroke={C.line}/>
              {cover?<At x={0} y={0} w={73} h={100} style={{borderRadius:unit(8),overflow:'hidden'}}>
                <Image source={cover} contentFit="cover" style={{width:'100%',height:'100%'}}/>
              </At>:<>
                <I x={36} y={39} name={item.icon} col={C.green} size={28}/>
                {[43,31,37].map((n,k)=><Box key={k} x={15} y={62+k*7} w={n} h={2} r={1} fill="#58675F"/>)}
              </>}
              <T x={91} y={22} size={19} weight="semi" w={230}>{item.name}</T>
              <T x={91} y={43} size={12} weight="medium" col={C.dim}>{fullDate(item.archivedAt!)}</T>
              <I x={97} y={67} name="check" size={14} col={C.green}/>
              <T x={110} y={72} size={13} weight="medium" col={C.soft}>{tasks.filter(t=>t.status==='done').length} / {tasks.length} görev</T>
              <I x={98} y={89} name="image" size={13} col={C.dim}/>
              <T x={110} y={93} size={12} col={C.dim}>{count} görsel</T>
              <I x={345} y={26} name="right" size={17} col={C.dim}/>
            </Hit>
            <Line y={116}/>
          </View>;
        }} ListEmptyComponent={<View style={{height:unit(70)}}><T y={28} w={352} col={C.dim}>Arşivde proje yok.</T></View>}/>
    </View>
    {selected&&<ProjectMenu key={selected.id} project={selected} nav={nav} onClose={()=>setMenuId(undefined)}/>}
  </Frame>;
}
