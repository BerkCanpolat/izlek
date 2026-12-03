import { Image, type ImageSource } from 'expo-image';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { archiveProject } from './db';
import { demoGallery, mediaSource, selectImages, storeMedia, type Picked } from './media';
import { dayId, days, fullDate, dayMonth, fromDay, monday, measure, periodLabel, shiftPeriod, type Period, type Project } from './model';
import type { Nav } from './navigation';
import { useNotice } from './project-notice';
import { ProjectMenu } from './project-menu';
import { TechTags } from './projects';
import { act, useData } from './state';
import { Action, At, Box, C, Frame, Heading, Hit, I, IconButton, Line, MenuRow, Progress, Range, Section, Segments, Sheet, StateMark, T, Tabs,
  TaskRow, Top, useDesign } from './ui';

type GalleryItem={source:ImageSource|number;name:string};

function useGallery(id:string):GalleryItem[]{
  const data=useData();
  const real=data.media.filter(m=>m.projectId===id&&m.kind==='gallery').map(m=>({source:{uri:mediaSource(m)},name:m.name}));
  return [...demoGallery(id),...real];
}

export function FinishProject({project,nav}:{project:Project;nav:Nav}){
  const data=useData(),{unit}=useDesign(),notice=useNotice();
  const tasks=data.tasks.filter(t=>t.projectId===project.id);
  const done=tasks.filter(t=>t.status==='done').length;
  const [photos,setPhotos]=useState<Picked[]>([]),[busy,setBusy]=useState(false);
  const existing=useGallery(project.id);
  const source=photos[0]?{uri:photos[0].uri}:existing[0]?.source;
  const add=()=>void act(selectImages,items=>setPhotos(old=>[...old,...items]));
  async function finish(){
    if(busy||done!==tasks.length)return;
    setBusy(true);
    await act(async()=>{
      for(const photo of photos)await storeMedia(photo,project.id,'gallery');
      await archiveProject(project.id);
    },()=>{nav.goTab('archive');notice({title:'Proje arşivlendi',detail:project.name});});
    setBusy(false);
  }
  return <Frame nav="projects" goTab={nav.goTab}>
    <Top back={nav.back}/>
    <Heading title={project.name} y={118} size={40}/>
    <T y={150} size={14} weight="medium" col={C.soft}>{done} / {tasks.length} görev tamamlandı</T>
    <Progress y={169} value={tasks.length?done/tasks.length:0} col={C.green}/>
    <Tabs y={207} items={['Özet','Görevler','İstatistikler','Teknolojiler']} active={1} onChange={()=>undefined}/>
    <Segments y={245} items={['Yapılacak','Yapılıyor','Bitti']} active={2} onChange={()=>undefined}/>
    <Sheet visible onClose={nav.back} height={500}>
      <T y={58} size={29} weight="semi">Projeyi tamamla</T>
      <T y={85} w={352} size={14} col={C.soft}>{project.name} arşive taşınacak.</T>
      <StateMark x={34} y={123} state={done===tasks.length?'done':'todo'} size={18}/>
      <T x={51} y={128} size={14} col={done===tasks.length?C.green:C.soft} weight="medium">
        {done} / {tasks.length} görev tamamlandı
      </T>
      <Line y={148}/>
      <T y={182} size={17} weight="semi">Ekran görüntüleri</T>
      <T x={280} y={182} w={96} size={12} align="right" weight="medium" col={C.dim}>İsteğe bağlı</T>
      {!!source&&<At x={24} y={201} w={87} h={121} style={{overflow:'hidden',borderRadius:unit(8)}}>
        <Image source={source} style={{width:'100%',height:'100%'}} contentFit="cover"/>
      </At>}
      <Hit x={source?124:24} y={201} w={124} h={121} label="Görsel ekle" action={add}>
        <Box x={0} y={0} w={124} h={121} r={9} fill={C.bg} stroke={C.line}/>
        <I x={62} y={44} name="image" size={23}/>
        <T x={0} w={124} y={74} align="center" size={13} weight="semi" col={C.soft}>Görsel ekle</T>
      </Hit>
      <T y={345} size={12} col={C.dim}>
        {done!==tasks.length?'Önce açık görevleri bitir.':photos.length?photos.length+' görsel seçildi':''}
      </T>
      <Action y={380} h={50} title="Tamamla ve arşivle" disabled={busy||done!==tasks.length} onPress={()=>void finish()}/>
      <Action y={434} h={45} title="Vazgeç" style="quiet" onPress={nav.back}/>
    </Sheet>
  </Frame>;
}

function ArchivedStats({project}:{project:Project}){
  const data=useData();
  const [period,setPeriod]=useState<Exclude<Period,'year'>|'all'>('all');
  const [date,setDate]=useState(()=>new Date(project.archivedAt??Date.now()));
  const tasks=useMemo(()=>data.tasks.filter(t=>t.projectId===project.id),[data.tasks,project.id]);
  const metric=period==='all'?null:measure(tasks,date,period);
  const shown=metric?.completed??tasks.filter(t=>t.completedAt!==null);
  const created=metric?.made.length??tasks.length;
  const group=new Map<string,number>();
  for(const t of shown)if(t.completedAt!==null){
    const week=dayId(monday(new Date(t.completedAt)));
    group.set(week,(group.get(week)??0)+1);
  }
  const rows=[...group.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(-3);
  const span=period==='all'?dayMonth(project.createdAt)+' - '+fullDate(project.archivedAt??Date.now()):periodLabel(date,period);
  const active=new Set(shown.filter(t=>t.completedAt).map(t=>dayId(t.completedAt!))).size;
  const avg=shown.length?shown.reduce((sum,t)=>sum+((t.completedAt??t.createdAt)-t.createdAt)/86400000,0)/shown.length:0;
  const offset=rows.length>=3?42:0;
  return <>
    <Segments y={235} items={['Gün','Hafta','Ay','Tümü']} active={(['day','week','month','all'] as const).indexOf(period)}
      onChange={i=>setPeriod((['day','week','month','all'] as const)[i]!)}/>
    <Range y={306} label={span}
      back={()=>{if(period!=='all')setDate(d=>shiftPeriod(d,period,-1));}}
      next={()=>{if(period!=='all')setDate(d=>shiftPeriod(d,period,1));}}/>
    <Line y={320}/>
    <T y={370} size={45} weight="semi">{created}</T>
    <T y={392} size={13} weight="medium" col={C.soft}>Oluşturulan</T>
    <T x={217} y={370} size={45} weight="semi" col={C.green}>{shown.length}</T>
    <T x={217} y={392} size={13} weight="medium" col={C.soft}>Tamamlanan</T>
    <Line y={416}/>
    <Section title="Tamamlanan görevler" y={449}/>
    {rows.map(([day,count],i)=><At y={466+i*57} w={400} h={48} key={day}>
      <T y={18} size={13} weight="medium" col={C.soft}>{dayMonth(fromDay(day))} - {dayMonth(days(fromDay(day),6))}</T>
      <T x={270} w={104} align="right" y={18} size={14} weight="mono">{count}</T>
      <Progress y={29} value={count/Math.max(1,...rows.map(r=>r[1]))} col={C.green} height={5}/>
    </At>)}
    <Line y={587+offset}/>
    <T y={617+offset} size={12} weight="medium" col={C.soft}>Aktif gün</T>
    <T y={651+offset} size={23} weight="semi">{active} gün</T>
    <T x={217} y={617+offset} size={12} weight="medium" col={C.soft}>Ort. bitirme</T>
    <T x={217} y={651+offset} size={23} weight="semi">{avg.toLocaleString('tr-TR',{maximumFractionDigits:1})} gün</T>
  </>;
}

export function ArchiveProject({project,nav}:{project:Project;nav:Nav}){
  const {unit}=useDesign(),data=useData(),gallery=useGallery(project.id);
  const [tab,setTab]=useState(0),[more,setMore]=useState<'options'|'delete'|null>(null),[tech,setTech]=useState(false);
  const tasks=data.tasks.filter(t=>t.projectId===project.id).sort((a,b)=>(b.completedAt??0)-(a.completedAt??0));
  const count=tasks.filter(t=>t.status==='done').length;
  const elapsed=project.archivedAt?Math.max(1,Math.round((project.archivedAt-project.createdAt)/86400000)+1):0;
  const add=()=>void act(async()=>{
    const results=await selectImages();
    for(const item of results)await storeMedia(item,project.id,'gallery');
  });
  const open=(i:number)=>nav.open('gallery-image',{id:project.id,index:String(i)});
  const panels=Math.max(1,Math.ceil(gallery.length/2));
  const hasGoals=data.milestones.some(m=>m.projectId===project.id);
  const yUntil=tab===0?Math.max(748,(hasGoals?1042:987)+(panels>1?(panels-1)*286:0)):tab===1?Math.max(748,283+tasks.length*55):748;
  const bottom=panels>1?(panels-1)*286:0;
  return <Frame nav="archive" goTab={nav.goTab} bodyHeight={yUntil}>
    <Top back={nav.back} right={{icon:'more',label:'Arşiv seçenekleri',action:()=>setMore('options')}}
      right2={{icon:'download',label:'README hazırla',action:()=>nav.open('readme',{id:project.id})}}/>
    <Heading title={project.name} y={123} size={40}/>
    <StateMark x={33} y={152} state="done" size={18}/>
    <T x={47} y={156} size={13} weight="semi" col={C.green}>Tamamlandı</T>
    <Box x={142} y={151} w={3} h={3} r={1.5} fill={C.dim}/>
    <T x={154} y={156} size={13} col={C.soft}>{project.archivedAt?fullDate(project.archivedAt):'—'}</T>
    <Tabs y={202} items={['Görseller','Görevler','İstatistikler']} active={tab} onChange={setTab}/>
    {tab===0&&<>
      <Section title="Ekran görüntüleri" y={252} meta={gallery.length+' görsel'}/>
      {gallery.map((m,i)=><Hit x={i%2?207:24} y={267+Math.floor(i/2)*286} w={169} h={280} key={i}
        label={m.name} action={()=>open(i)}>
        <At x={0} y={0} w={169} h={253} style={{borderRadius:unit(8),overflow:'hidden'}}>
          <Image source={m.source} style={{width:'100%',height:'100%'}} contentFit="cover" cachePolicy="memory-disk"/>
        </At>
        <T x={0} y={279} w={169} size={12} weight="medium" col={C.soft}>{m.name}</T>
      </Hit>)}
      {!gallery.length&&<T y={298} w={352} col={C.dim}>Bu projeye görsel eklenmemiş.</T>}
      <Action y={569+bottom} title="Görsel ekle" style="secondary" icon="plus" onPress={add}/>
      <Line y={632+bottom}/>
      <T y={655+bottom} size={12} weight="medium" col={C.dim}>Görevler</T>
      <T y={680+bottom} size={24} weight="semi" col={C.green}>{count} / {tasks.length}</T>
      <T x={207} y={655+bottom} size={12} weight="medium" col={C.dim}>Proje süresi</T>
      <T x={207} y={680+bottom} size={24} weight="semi">{elapsed} gün</T>
      <TechTags ids={project.tech.slice(0,3)} y={697+bottom} overflow={Math.max(0,project.tech.length-3)} onOverflow={()=>setTech(true)}/>
      {hasGoals&&<MenuRow y={746+bottom} icon="target" title="Sürüm hedefleri" onPress={()=>nav.open('milestones',{id:project.id})}/>}
      <MenuRow y={(hasGoals?801:746)+bottom} icon="note" title="Karar günlüğü" onPress={()=>nav.open('decisions',{id:project.id})}/>
      <MenuRow y={(hasGoals?856:801)+bottom} icon="download" title="README hazırla" onPress={()=>nav.open('readme',{id:project.id})}/>
      <MenuRow y={(hasGoals?911:856)+bottom} icon="edit" title="README bilgilerini düzenle" onPress={()=>nav.open('project-docs',{id:project.id})}/>
      <MenuRow y={(hasGoals?966:911)+bottom} icon="trash" title="Projeyi sil" danger onPress={()=>setMore('delete')}/>
    </>}
    {tab===1&&<>
      <Section title="Tamamlanan görevler" y={256} meta={count+' / '+tasks.length}/>
      {tasks.map((t,i)=><TaskRow key={t.id} y={270+i*55} task={t} project={project.name}
        meta={t.completedAt!==null?dayMonth(t.completedAt):undefined} metaColor={C.green}
        onOpen={()=>nav.open('task',{id:t.id})} onCheck={()=>nav.open('task',{id:t.id})}/>)}
    </>}
    {tab===2&&<ArchivedStats project={project}/>}
    {more&&<ProjectMenu project={project} nav={nav} initialMode={more} onClose={()=>setMore(null)} afterDelete={nav.back}/>}
    <Sheet visible={tech} height={275} onClose={()=>setTech(false)}>
      <Section y={49} title="Teknolojiler"/>
      <At x={0} y={67} w={400} h={189}>
        <ScrollView><TechTags ids={project.tech}/></ScrollView>
      </At>
    </Sheet>
  </Frame>;
}

export function GalleryImage({projectId,start,nav}:{projectId:string;start:number;nav:Nav}){
  const gallery=useGallery(projectId),{unit}=useDesign();
  const [index,setIndex]=useState(()=>Math.max(0,Math.min(start,gallery.length-1)));
  const item=gallery[index];
  const zoom=useSharedValue(1),initial=useSharedValue(1);
  const shift=(d:number)=>{setIndex(i=>Math.max(0,Math.min(gallery.length-1,i+d)));zoom.value=withSpring(1);};
  const pinch=Gesture.Pinch().onStart(()=>{initial.value=zoom.value;})
    .onUpdate(e=>{zoom.value=Math.max(1,Math.min(5,initial.value*e.scale));});
  const pan=Gesture.Pan().activeOffsetX([-25,25]).onEnd(e=>{if(zoom.value<=1&&Math.abs(e.translationX)>55)scheduleOnRN(shift,e.translationX>0?-1:1);});
  const gesture=Gesture.Simultaneous(pinch,pan);
  const transform=useAnimatedStyle(()=>({transform:[{scale:zoom.value}]}));
  return <Frame bodyHeight={760} scroll={false}>
    <Top title={(index+1)+' / '+gallery.length} back={nav.back} close/>
    {item&&<At x={40} y={135} w={320} h={496}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[{width:unit(320),height:unit(496),borderRadius:unit(8),overflow:'hidden'},transform]}>
          <Image source={item.source} style={{width:'100%',height:'100%'}} contentFit="contain"/>
        </Animated.View>
      </GestureDetector>
    </At>}
    <T y={665} w={352} size={15} weight="medium" align="center" col={C.soft}>{item?.name}</T>
    <IconButton x={154} y={716} icon="back" size={18} label="Önceki görsel" onPress={()=>shift(-1)} col={index?C.white:C.dim}/>
    <IconButton x={246} y={716} icon="right" size={18} label="Sonraki görsel" onPress={()=>shift(1)} col={index<gallery.length-1?C.white:C.dim}/>
    {gallery.length<=6?gallery.map((_,i)=><Box key={i} x={198-(gallery.length-1)*7+i*14} y={713} w={6} h={6} r={3}
      fill={i===index?C.white:C.line}/>):<T x={173} y={721} w={54} align="center" size={11} weight="mono" col={C.dim}>{index+1}/{gallery.length}</T>}
  </Frame>;
}
