import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { saveProject, starProject, moveTask, type ProjectInput } from './db';
import { DatePicker } from './fields';
import { demoCover, mediaSource, selectImages, storeMedia, type Picked } from './media';
import { LABELS, STATUSES, SWATCHES, dayId, days, fromDay, fullDate, shortDate, type Label, type Project, type Status, type Task } from './model';
import type { Nav } from './navigation';
import { act, useData } from './state';
import { technologies, technologyById } from './technologies';
import {
  Action,At,Box,Brand,C,ChoiceRow,Field,Frame,Heading,Hit,I,Icon,IconButton,Line,MenuRow,Progress,
  SearchBox,Section,Segments,Sheet,StateMark,T,Tabs,TagRow,Top,Txt,useDesign,
} from './ui';

export const projectTabs=['Özet','Görevler','İstatistikler','Teknolojiler'];
const frequent=['react','typescript','tailwindcss','shadcnui','reactquery','nextdotjs','vite'];

export function TechTags({ids,y,x=24,w=352,overflow,onOverflow}:{
  ids:readonly string[];y?:number;x?:number;w?:number;overflow?:number;onOverflow?:()=>void;
}){
  const {unit}=useDesign();
  const style={flexDirection:'row',flexWrap:'wrap',gap:unit(7)} as const;
  const tags=<>
    {ids.map(id=>{
      const item=technologyById.get(id);
      return item?<View key={id} style={{paddingHorizontal:unit(9),height:unit(32),borderRadius:unit(8),
        flexDirection:'row',alignItems:'center',gap:unit(6),borderWidth:unit(.7),borderColor:C.line,backgroundColor:C.surface}}>
        <Brand id={id} size={14}/>
        <Txt size={12.5} col={C.soft} weight="medium">{item.name}</Txt>
      </View>:null;
    })}
    {overflow&&overflow>0?<Pressable onPress={onOverflow} accessibilityRole="button" accessibilityLabel={overflow+' teknoloji daha'}
      style={{width:unit(38),height:unit(32),borderRadius:unit(8),backgroundColor:C.surface,borderWidth:unit(.7),
        borderColor:C.line,alignItems:'center',justifyContent:'center'}}>
      <Txt size={11} col={C.soft} weight="mono">+{overflow}</Txt>
    </Pressable>:null}
  </>;
  if(y===undefined)return <View style={[style,{marginLeft:unit(x),width:unit(w),minHeight:unit(32)}]}>{tags}</View>;
  return <At x={x} y={y} w={w} style={style}>{tags}</At>;
}

function TechRow({id,selectable,selected,onPress}: {id:string;selectable?:boolean;selected?:boolean;onPress?:()=>void}){
  const {unit}=useDesign();
  const item=technologyById.get(id);
  if(!item)return null;
  const content=<>
    <At x={24} y={8} w={39} h={39} pointerEvents="none" style={{backgroundColor:C.raised,borderRadius:unit(9),alignItems:'center',justifyContent:'center'}}>
      <Brand id={id} size={19}/>
    </At>
    <T x={76} y={24} w={252} size={16} weight="medium">{item.name}</T>
    <T x={76} y={43} w={240} size={12} col={C.dim}>{item.group}</T>
    {selectable&&<>
      <Box x={352} y={17} w={22} h={22} r={5} fill={selected?C.white:undefined} stroke={selected?undefined:'#777777'}/>
      {selected&&<I name="check" x={363} y={28} size={18} col={C.bg}/>}
    </>}
    <Line y={56}/>
  </>;
  return <View style={{height:unit(57)}}>
    {selectable&&onPress?<Hit x={0} y={0} w={400} h={57} label={item.name}
      selected={selected} role="checkbox" action={onPress}>{content}</Hit>:content}
  </View>;
}

export function TechPicker({initial,back,apply}:{
  initial:string[];back:()=>void;apply:(ids:string[])=>void;
}){
  const {unit,bottom}=useDesign();
  const [value,setValue]=useState(''),[group,setGroup]=useState('Tümü'),[selected,setSelected]=useState(initial);
  const query=useDeferredValue(value.trim().toLocaleLowerCase('tr'));
  const groups=['Tümü', ...new Set(technologies.map(x=>x.group))];
  const rows=useMemo(()=>{
    const result=technologies.filter(item=>(group==='Tümü'||item.group===group)&&
      (!query||item.name.toLocaleLowerCase('tr').includes(query)||item.id.toLowerCase().includes(query)));
    return query||group!=='Tümü'?result:[...result].sort((a,b)=>{
      const i=frequent.indexOf(a.id),j=frequent.indexOf(b.id);
      return (i<0?999:i)-(j<0?999:j);
    });
  },[group,query]);
  function toggle(id:string){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
  const listTop=query?247:282;
  return <Frame scroll={false}>
    <Top back={back}/>
    <Heading title="Teknoloji seç" y={116} size={38}/>
    <SearchBox y={137} value={value} onChange={setValue} placeholder="Teknoloji ara"/>
    {query? <Section title="Arama sonuçları" y={233} meta={rows.length+' sonuç'}/>
    :<>
      <At y={203} x={24} w={352} h={35}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:unit(6)}}>
          {groups.map(g=><Pressable accessibilityRole="tab" accessibilityState={{selected:group===g}} key={g} onPress={()=>setGroup(g)}
            style={{height:unit(34),paddingHorizontal:unit(15),borderRadius:unit(17),borderWidth:unit(.7),
              borderColor:C.line,backgroundColor:group===g?C.white:C.surface,justifyContent:'center'}}>
            <Txt size={12} weight="medium" col={group===g?C.ink:C.soft}>{g}</Txt>
          </Pressable>)}
        </ScrollView>
      </At>
      <Section title={group==='Tümü'?'Hızlı seçim':group} meta={rows.length+' teknoloji'} y={270}/>
    </>}
    <View style={{position:'absolute',top:unit(listTop),bottom:bottom+unit(110),width:'100%'}}>
      <FlashList data={rows} keyExtractor={x=>x.id} keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}
        extraData={selected} renderItem={({item})=><TechRow id={item.id} selectable selected={selected.includes(item.id)} onPress={()=>toggle(item.id)}/>}
        ListEmptyComponent={<View style={{height:unit(56)}}><T y={27} w={352} col={C.dim}>Eşleşen teknoloji yok.</T></View>}
        ListFooterComponent={query&&selected.length?<View style={{height:unit(142)}}>
          <Section title="Seçtiklerin" meta={selected.length+' teknoloji'} y={55}/>
          <TechTags ids={selected.slice(0,6)} y={74} overflow={Math.max(0,selected.length-6)}/>
        </View>:null}/>
    </View>
    <View style={{position:'absolute',bottom,height:unit(110),width:'100%',backgroundColor:C.bg}}>
      <Line x={0} end={400} y={0}/>
      <T y={25} size={13} weight="medium" col={C.soft}>{selected.length} seçili</T>
      <Hit x={247} y={4} w={129} h={39} label="Seçimi temizle" action={()=>setSelected([])}>
        <T x={0} w={129} y={21} align="right" size={13} weight="medium" col={C.dim}>Seçimi temizle</T>
      </Hit>
      <Action y={42} h={49} title="Seçimi uygula" onPress={()=>apply(selected)}/>
    </View>
  </Frame>;
}

export function ProjectForm({project,nav}:{project?:Project;nav:Nav}){
  const data=useData();
  const {unit}=useDesign();
  const [input,setInput]=useState<ProjectInput>(()=>({
    name:project?.name??'',description:project?.description??'',area:project?.area??'',deadline:project?.deadline??null,
    color:project?.color??SWATCHES[0]!.value,tech:project?.tech??[],
  }));
  const [picker,setPicker]=useState(false),[date,setDate]=useState(false),[busy,setBusy]=useState(false);
  const [cover,setCover]=useState<Picked>();
  const stored=project?data.media.find(m=>m.projectId===project.id&&m.kind==='cover'):undefined;
  const image=cover?{uri:cover.uri}:stored?{uri:mediaSource(stored)}:project?demoCover(project.id):undefined;
  function field<K extends keyof ProjectInput>(key:K,value:ProjectInput[K]){
    setInput(v=>({...v,[key]:value}));
  }
  async function commit(){
    if(busy||!input.name.trim())return;
    setBusy(true);
    await act(async()=>{
      const id=await saveProject(input,project?.id);
      if(cover) await storeMedia(cover,id,'cover',null,stored);
      return id;
    },id=>{ if(project)nav.back();else nav.replace('project',{id}); });
    setBusy(false);
  }
  if(picker)return <TechPicker initial={input.tech} back={()=>setPicker(false)}
    apply={ids=>{field('tech',ids);setPicker(false);}}/>;
  if(project)return <Frame bodyHeight={788}>
    <Top back={nav.back} close/>
    <Heading title="Projeyi düzenle" y={118} size={37}/>
    <Field y={153} label="Proje adı" value={input.name} onChange={v=>field('name',v)} maxLength={80}/>
    <T y={245} size={12} col={C.soft} weight="medium">Kapak görseli · İsteğe bağlı</T>
    <Action x={218} y={227} w={158} h={41} icon="image" title={image?'Kapağı değiştir':'Kapak ekle'} style="secondary"
      onPress={()=>void act(()=>selectImages(false),items=>setCover(items[0]))}/>
    <At x={24} y={280} w={352} h={93} style={{backgroundColor:C.surface,borderRadius:unit(9),overflow:'hidden'}}>
      {image&&<Image source={image} contentFit="cover" style={{width:'100%',height:'100%'}}/>}
    </At>
    <Field y={407} h={60} label="Açıklama" value={input.description} onChange={v=>field('description',v)} multiline/>
    <Field y={514} w={167} label="Hedef bitiş · İsteğe bağlı" value={input.deadline?fullDate(fromDay(input.deadline)):''}
      onPress={()=>setDate(true)} placeholder="Tarih seç"/>
    <Field x={209} y={514} w={167} label="Alan · İsteğe bağlı" value={input.area} onChange={v=>field('area',v)} placeholder="Frontend" maxLength={40}/>
    <MenuRow y={625} icon="projects" title="Teknolojiler" sub={input.tech.length+' teknoloji'} onPress={()=>setPicker(true)}/>
    <Action y={719} h={49} title="Değişiklikleri kaydet" disabled={busy||!input.name.trim()} onPress={()=>void commit()}/>
    <DatePicker visible={date} value={input.deadline} title="Hedef bitiş" close={()=>setDate(false)} onChange={v=>field('deadline',v)}/>
  </Frame>;
  const shown=input.tech.slice(0,6);
  const tagsExtra=shown.length>3?40:0;
  const height=792+tagsExtra;
  return <Frame bodyHeight={height}>
    <Top back={nav.back} close/>
    <Heading title="Yeni proje" y={119} size={40}/>
    <Field y={160} label="Proje adı" value={input.name} onChange={v=>field('name',v)} placeholder="Proje adı" maxLength={80}/>
    <Field y={252} h={70} label="Açıklama · İsteğe bağlı" value={input.description} onChange={v=>field('description',v)}
      placeholder="Proje hakkında bir not" multiline/>
    <Line y={352}/>
    <T y={385} size={16} weight="semi">Proje rengi</T>
    {SWATCHES.map((swatch,i)=><Hit key={swatch.name} x={28+i*73} y={402} w={48} h={62} label={swatch.name}
      role="checkbox" selected={input.color===swatch.value} action={()=>field('color',swatch.value)}>
      {input.color===swatch.value&&<Box x={4} y={3} w={40} h={40} r={20} stroke={C.white} border={1.3}/>}
      <Box x={9} y={8} w={30} h={30} r={15} fill={swatch.value}/>
      {input.color===swatch.value&&<I x={24} y={23} name="check" size={16} col={C.ink}/>}
      <T x={0} w={48} y={56} align="center" size={11} weight="medium" col={C.soft}>{swatch.name}</T>
    </Hit>)}
    <Line y={487}/>
    <Section title="Teknolojiler" y={523} meta={input.tech.length+' seçili'}/>
    <TechTags ids={shown} y={541} overflow={Math.max(0,input.tech.length-6)} onOverflow={()=>setPicker(true)}/>
    <Action y={589+tagsExtra} icon="plus" title="Teknoloji seç" style="secondary" onPress={()=>setPicker(true)}/>
    <Action y={715+tagsExtra} h={50} title="Projeyi oluştur" disabled={busy||!input.name.trim()} onPress={()=>void commit()}/>
  </Frame>;
}

function projectStats(data:Task[]){
  const done=data.filter(t=>t.status==='done').length;
  return {done,percent:data.length?Math.round(done/data.length*100):0};
}

function ProjectHero({project,tab,setTab,nav,tasks,menu}:{
  project:Project;tab:number;setTab:(v:number)=>void;nav:Nav;tasks:Task[];menu:()=>void;
}){
  const {done,percent}=projectStats(tasks);
  return <>
    <Top back={nav.back} right={{icon:'more',label:'Proje seçenekleri',action:menu}}
      right2={{icon:'star',label:project.starred?'Yıldızı kaldır':'Projiyi yıldızla',filled:!!project.starred,
        action:()=>void act(()=>starProject(project))}}/>
    <Heading title={project.name} y={118} size={40}/>
    {tab!==0&&<>
      <T y={145} size={13} weight="medium" col={C.soft}>{done} / {tasks.length} görev tamamlandı</T>
      <T x={260} w={116} y={145} size={12} weight="mono" align="right" col={C.soft}>%{percent}</T>
      <Progress y={155} value={percent/100} height={3}/>
    </>}
    <Tabs y={tab===0?164:188} items={projectTabs} active={tab} onChange={setTab}/>
  </>;
}

function Overview({project,tasks,nav,setTab}:{
  project:Project;tasks:Task[];nav:Nav;setTab:(tab:number)=>void;
}){
  const {unit}=useDesign();
  const data=useData();
  const cover=data.media.find(m=>m.projectId===project.id&&m.kind==='cover');
  const src=cover?{uri:mediaSource(cover)}:demoCover(project.id);
  const {done,percent}=projectStats(tasks);
  return <View pointerEvents="box-none" style={{paddingTop:unit(src?198:205)}}>
    {!!src&&<View style={{height:unit(119),marginHorizontal:unit(24),marginBottom:unit(14),overflow:'hidden',borderRadius:unit(9)}}>
      <Image source={src} contentFit="cover" style={{width:'100%',height:'100%'}}/>
    </View>}
    <Txt size={14} col={C.soft} lines={2} style={{marginHorizontal:unit(24),marginBottom:unit(14)}}>
      {project.description || 'Proje açıklaması ekle'}
    </Txt>
    <TechTags ids={project.tech.slice(0,3)} overflow={Math.max(0,project.tech.length-3)} onOverflow={()=>setTab(3)}/>
    <View style={{marginTop:unit(21),height:unit(318)}}>
      <Line y={0}/>
      <Section title="Proje ilerlemesi" y={29} meta={'%'+percent}/>
      <Progress y={45} value={percent/100}/>
      {[{n:done,l:'Tamamlanan',color:C.green},{n:tasks.length-done,l:'Kalan',color:C.white},
        {n:tasks.length,l:'Toplam',color:C.white}].map((row,i)=><At x={24+i*121} y={60} w={112} h={56} key={row.l}>
        <T x={0} y={28} size={26} weight="semi" col={row.color}>{row.n}</T>
        <T x={0} y={47} size={12} col={C.soft}>{row.l}</T>
      </At>)}
      <Line y={130}/>
      <T y={159} size={17} weight="semi">Proje bilgileri</T>
      <Hit x={285} y={134} w={91} h={44} label="Projeyi düzenle" action={()=>nav.open('edit-project',{id:project.id})}>
        <I x={23} y={20} name="edit" size={15} col={C.dim}/>
        <T x={30} y={25} w={61} align="right" size={12} weight="semi" col={C.soft}>Düzenle</T>
      </Hit>
      <I x={35} y={193} name="today" size={19} col={C.dim}/>
      <T x={54} y={198} size={14} weight="medium" col={C.soft}>Hedef bitiş</T>
      <T x={190} w={186} y={198} align="right" size={13} weight="mono">{project.deadline?fullDate(fromDay(project.deadline)):'—'}</T>
      <Line y={216}/>
      <I x={35} y={237} name="flag" size={18} col={C.dim}/>
      <T x={54} y={242} size={14} weight="medium" col={C.soft}>Alan</T>
      <T x={190} w={186} y={242} size={14} align="right" weight="medium">{project.area||'—'}</T>
      <Action y={270} title="Görevleri aç" onPress={()=>setTab(1)}/>
    </View>
  </View>;
}

type Drop=(id:string,dx:number,dy:number)=>void;
function BoardCard({task,x,y,nav,drop}:{task:Task;x:number;y:number;nav:Nav;drop:Drop}){
  const {unit,scale}=useDesign();
  const dx=useSharedValue(0),dy=useSharedValue(0),drag=useSharedValue(false);
  const gesture=Gesture.Pan().activateAfterLongPress(230)
    .onStart(()=>{drag.value=true;})
    .onUpdate(e=>{dx.value=e.translationX;dy.value=e.translationY;})
    .onEnd(e=>{scheduleOnRN(drop,task.id,e.translationX/scale,e.translationY/scale);})
    .onFinalize(()=>{dx.value=withSpring(0,{damping:23,stiffness:335});dy.value=withSpring(0,{damping:23,stiffness:335});drag.value=false;});
  const style=useAnimatedStyle(()=>({transform:[{translateX:dx.value},{translateY:dy.value},{scale:drag.value?1.045:1}],
    zIndex:drag.value?5:0,elevation:drag.value?6:0}));
  return <GestureDetector gesture={gesture}>
    <Animated.View style={[{position:'absolute',left:unit(x),top:unit(y),width:unit(156),height:unit(58)},style]}>
      <Hit x={0} y={0} w={156} h={58} label={task.title} action={()=>nav.open('task',{id:task.id})}>
        <Box x={0} y={0} w={156} h={58} r={8} fill={C.surface} stroke={C.line}/>
        <T x={9} y={20} w={139} size={12} weight="medium">{task.title}</T>
        <TagRow x={9} y={28} labels={task.labels.slice(0,1)}/>
        {task.dueOn&&<T x={81} y={42} w={67} size={10.5} align="right" weight="mono" col={C.dim}>{shortDate(fromDay(task.dueOn))}</T>}
      </Hit>
    </Animated.View>
  </GestureDetector>;
}

function TaskListLine({task,y,nav}:{task:Task;y:number;nav:Nav}){
  return <Hit x={24} y={y} w={352} h={53} label={task.title} action={()=>nav.open('task',{id:task.id})}>
    <StateMark x={11} y={23} size={17} state={task.status}/>
    <T x={34} y={20} w={246} size={14} weight="medium">{task.title}</T>
    <TagRow x={34} y={27} labels={task.labels.slice(0,3)}/>
    {task.dueOn&&<T x={248} w={80} y={19} size={10.5} col={C.dim} weight="mono" align="right">{shortDate(fromDay(task.dueOn))}</T>}
    <I x={343} y={24} name="right" size={15} col={C.dim}/>
    <Line x={0} end={352} y={53}/>
  </Hit>;
}

type Filter={states:Status[];labels:Label[];dates:string[]};
const clearFilter:Filter={states:[],labels:[],dates:[]};
function flip<T>(list:T[],v:T){return list.includes(v)?list.filter(x=>x!==v):[...list,v];}

function Board({project,tasks,header,nav}:{
  project:Project;tasks:Task[];header:ReactNode;nav:Nav;
}){
  const [view,setView]=useState(0),[expanded,setExpanded]=useState(false),[search,setSearch]=useState(false);
  const [query,setQuery]=useState(''),[showFilters,setShowFilters]=useState(false);
  const [filters,setFilters]=useState<Filter>(clearFilter),[draft,setDraft]=useState<Filter>(clearFilter);
  const q=useDeferredValue(query.toLocaleLowerCase('tr').trim());
  const today=dayId(),nextWeek=dayId(days(new Date(),7));
  const visible=useMemo(()=>tasks.filter(t=>{
    const okText=!q||(t.title+' '+t.note).toLocaleLowerCase('tr').includes(q);
    const okState=!filters.states.length||filters.states.includes(t.status);
    const okLabel=!filters.labels.length||filters.labels.some(l=>t.labels.includes(l));
    const d=t.dueOn;
    const okDate=!filters.dates.length||!!d&&filters.dates.some(rule=>
      rule==='Bugün'?d===today:rule==='Bu hafta'?d>=today&&d<nextWeek:d<today&&t.status!=='done');
    return okText&&okState&&okLabel&&okDate;
  }),[tasks,q,filters,today,nextWeek]);
  const todo=visible.filter(t=>t.status==='todo'),doing=visible.filter(t=>t.status==='doing');
  const done=visible.filter(t=>t.status==='done').sort((a,b)=>(b.completedAt??0)-(a.completedAt??0));
  const offset=search?57:0;
  const laneTop=279+offset;
  const rows=Math.max(4,todo.length,doing.length);
  const laneHeight=369+(rows-4)*63;
  const completedTop=laneTop+laneHeight+20;
  const bodyHeight=expanded?Math.max(748,laneTop+130+done.length*60):view===0
    ?Math.max(748,completedTop+73):Math.max(748,369+offset+(doing.length+todo.length)*54+62);
  const add=(status:Status)=>nav.open('new-task',{projectId:project.id,status});
  function drop(id:string,dx:number,dy:number){
    const task=visible.find(t=>t.id===id);
    if(!task)return;
    const peers=task.status==='todo'?todo:doing;
    const from=Math.max(0,peers.findIndex(t=>t.id===id));
    const x=(task.status==='todo'?110:290)+dx;
    const targetY=laneTop+56+from*63+dy;
    const status:Status=targetY+29>=completedTop-10?'done':x<200?'todo':'doing';
    const list=(status==='todo'?todo:doing).filter(t=>t.id!==id);
    const target=Math.round((targetY-(laneTop+56))/63);
    if(status===task.status&&Math.abs(dy)<27)return;
    void act(()=>moveTask(id,status,status==='done'?undefined:list[Math.max(0,target)]?.id));
  }
  const tags=filters.labels.length+filters.states.length+filters.dates.length;
  return <Frame bodyHeight={bodyHeight} nav="projects" goTab={nav.goTab}>
    {header}
    <Segments x={24} y={220} w={166} items={['Pano','Liste']} active={view} onChange={i=>{setView(i);setExpanded(false);}}/>
    <IconButton x={319} y={240} icon="search" label="Panoda ara" onPress={()=>{setSearch(v=>!v);setQuery('');}} col={C.soft}/>
    <IconButton x={368} y={240} icon="sliders" label="Görevleri filtrele" onPress={()=>{setDraft(filters);setShowFilters(true);}}/>
    {!!tags&&<Box x={378} y={225} w={5} h={5} r={2.5} fill={C.green}/>}
    {search&&<SearchBox y={274} value={query} onChange={setQuery} placeholder="Görev ara"/>}
    {expanded?<>
      <Hit x={24} y={laneTop+2} w={352} h={54} label="Bitti bölümünü kapat" action={()=>setExpanded(false)}>
        <Box x={0} y={0} w={352} h={54} r={9} fill={C.greenBg} stroke="#2B4035"/>
        <StateMark x={19} y={27} size={17} state="done"/>
        <T x={36} y={32} size={15} weight="semi" col={C.green}>Bitti</T>
        <T x={90} y={32} size={12} col={C.green}>{done.length} görev</T>
      </Hit>
      {done.map((task,i)=><TaskListLine key={task.id} task={task} y={laneTop+70+i*60} nav={nav}/>)}
      <Action y={Math.max(650,laneTop+76+done.length*60)} title="Açık görevlere dön" style="secondary" onPress={()=>setExpanded(false)}/>
    </>:view===0?<>
      {([todo,doing] as const).map((items,i)=>{
        const x=24+i*180,state=i===0?'todo':'doing';
        return <At key={state} x={x} y={laneTop} w={172} h={laneHeight}>
          <Box x={0} y={0} w={172} h={laneHeight} r={10} fill="#141414" stroke={C.line}/>
          <StateMark x={17} y={25} size={13} state={state}/>
          <T x={29} y={30} w={117} size={14} weight="semi">{i===0?'Yapılacak':'Yapılıyor'}</T>
          <T x={135} w={24} y={30} size={11} col={C.dim} align="right" weight="mono">{items.length}</T>
          <Line x={9} end={163} y={47}/>
          <Action x={8} y={laneHeight-53} w={156} h={46} title="Görev ekle" icon="plus" style="secondary" onPress={()=>add(state)}/>
        </At>;
      })}
      {[todo,doing].flatMap((items,i)=>items.map((task,j)=><BoardCard key={task.id} task={task}
        x={32+i*180} y={laneTop+56+j*63} nav={nav} drop={drop}/>))}
      <Hit x={24} y={completedTop} w={352} h={54} label="Bitti bölümünü aç" action={()=>setExpanded(true)}>
        <Box x={0} y={0} w={352} h={54} r={9} fill={C.greenBg} stroke="#2B4035"/>
        <StateMark x={19} y={27} size={17} state="done"/>
        <T x={36} y={32} size={15} weight="semi" col={C.green}>Bitti</T>
        <T x={90} y={32} size={12} col={C.green}>{done.length} görev</T>
        <I x={330} y={27} name="down" size={18} col={C.green}/>
      </Hit>
    </>:<>
      <Section y={295+offset} title="Yapılıyor" meta={doing.length+' görev'}/>
      {doing.map((t,i)=><TaskListLine key={t.id} task={t} y={308+offset+i*54} nav={nav}/>)}
      <Section y={345+offset+doing.length*54} title="Yapılacak" meta={todo.length+' görev'}/>
      {todo.map((t,i)=><TaskListLine key={t.id} task={t} y={357+offset+(doing.length+i)*54} nav={nav}/>)}
      <Action y={Math.max(688,367+offset+(doing.length+todo.length)*54)} title="Biten görevleri göster" icon="check"
        h={46} style="secondary" onPress={()=>setExpanded(true)}/>
    </>}
    <Sheet visible={showFilters} onClose={()=>setShowFilters(false)} height={503}>
      <T y={54} size={27} weight="semi">Görevleri filtrele</T>
      <Hit x={278} y={22} w={98} h={48} label="Filtreleri temizle" action={()=>setDraft(clearFilter)}>
        <T x={0} y={30} w={98} align="right" size={13} weight="medium" col={C.soft}>Temizle</T>
      </Hit>
      <Section y={95} title="Durum"/>
      <ChoiceRow y={110} items={STATUSES.map(x=>x.label)} selected={STATUSES.filter(x=>draft.states.includes(x.value)).map(x=>x.label)}
        onChange={name=>setDraft(f=>({...f,states:flip(f.states,STATUSES.find(s=>s.label===name)!.value)}))}/>
      <Line y={164}/>
      <Section y={196} title="Etiketler"/>
      <ChoiceRow y={212} items={LABELS} selected={draft.labels} onChange={name=>setDraft(f=>({...f,labels:flip(f.labels,name as Label)}))}/>
      <Line y={262}/>
      <Section y={296} title="Son tarih"/>
      <ChoiceRow y={313} items={['Bugün','Bu hafta','Gecikmiş']} selected={draft.dates}
        onChange={name=>setDraft(f=>({...f,dates:flip(f.dates,name)}))}/>
      <Action y={418} h={51} title="Sonuçları göster" onPress={()=>{setFilters(draft);setShowFilters(false);}}/>
    </Sheet>
  </Frame>;
}

export function ProjectPage({project,nav,analytics}:{
  project:Project;nav:Nav;analytics:(tasks:Task[])=>ReactNode;
}){
  const data=useData();
  const [tab,setTab]=useState(0),[editing,setEditing]=useState(false),[menu,setMenu]=useState(false);
  const tasks=useMemo(()=>data.tasks.filter(t=>t.projectId===project.id),[data.tasks,project.id]);
  const header=<ProjectHero project={project} tab={tab} setTab={setTab} nav={nav} tasks={tasks} menu={()=>setMenu(true)}/>;
  const options=<Sheet visible={menu} onClose={()=>setMenu(false)} height={241}>
    <Section y={46} title="Proje seçenekleri"/>
    <MenuRow y={63} icon="edit" title="Projeyi düzenle" onPress={()=>{setMenu(false);nav.open('edit-project',{id:project.id});}}/>
    <MenuRow y={120} icon="archive" title="Projeyi tamamla" onPress={()=>{setMenu(false);nav.open('finish',{id:project.id});}}/>
  </Sheet>;
  if(editing)return <TechPicker initial={project.tech} back={()=>setEditing(false)} apply={tech=>
    void act(()=>saveProject({...project,tech},project.id),()=>setEditing(false))}/>;
  if(tab===1)return <><Board project={project} tasks={tasks} header={header} nav={nav}/>{options}</>;
  return <Frame nav="projects" goTab={nav.goTab} bodyHeight={tab===3?Math.max(748,335+project.tech.length*57):748}>
    {header}
    {tab===0&&<Overview project={project} tasks={tasks} nav={nav} setTab={setTab}/>}
    {tab===2&&analytics(tasks)}
    {tab===3&&<>
      <Section y={240} title="Kullanılanlar" meta={project.tech.length+' teknoloji'}/>
      {project.tech.map((id,i)=><At key={id} y={254+i*57} w={400} h={57}><TechRow id={id}/></At>)}
      <Action y={Math.max(590,275+project.tech.length*57)} icon="plus" title="Teknolojileri düzenle" style="secondary" onPress={()=>setEditing(true)}/>
    </>}
    {options}
  </Frame>;
}
