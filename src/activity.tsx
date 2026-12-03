import { FlashList } from '@shopify/flash-list';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { View, type TextInput } from 'react-native';
import Svg,{ Circle, Line as SvgLine, Path, Rect, Text as SvgText } from 'react-native-svg';
import { saveReview, setDue, setStatus, undoStatus } from './db';
import { calendarCells, DatePicker, dayNames, MonthGrid, ProjectPicker } from './fields';
import {
  dayId,dayMonth,days,fromDay,fullDate,clockTime,measure,monday,monthYear,periodLabel,periodRange,
  shiftPeriod,todayTasks,PERIODS,type Activity as Entry,type Period,type Project,type Task,
} from './model';
import type { Nav } from './navigation';
import { taskSound } from './native-experience';
import { act, useData } from './state';
import {
  Action,At,Box,C,ChoiceRow,InlineInput,Frame,Heading,Hit,I,IconButton,Line,Range,RetainedPanel,Section,Segments,
  Sheet,StateMark,T,Tabs,TaskRow,Top,useDesign,
} from './ui';

const activityTabs=['Takvim','Harita','İstatistikler'];
const monthNames=['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'];
const toDashes=(n:number)=>n.toLocaleString('tr-TR',{maximumFractionDigits:1});

function dateSpan(first:Date,last:Date){return dayMonth(first)+' - '+fullDate(last);}
function seriesGroups(date:Date,period:Period){
  if(period==='year')return monthNames.map((label,i)=>({label,start:new Date(date.getFullYear(),i,1)}));
  const {start,end}=periodRange(date,period);
  if(period==='week')return dayNames.map((label,i)=>({label,start:days(start,i)}));
  if(period==='day')return [0,4,8,12,16,20].map(n=>({label:String(n).padStart(2,'0'),start:new Date(+start+n*3600000)}));
  return Array.from({length:Math.ceil(end.getDate()/7)},(_,i)=>({label:(i*7+1)+'. gün',start:days(start,i*7)}));
}
function compare(tasks:Task[],date:Date,period:Period,now:Date){
  const current=measure(tasks,date,period,now);
  const old=shiftPeriod(date,period,-1);
  const cutoff=current.cutoff<+shiftPeriod(current.start,period,1)-1
    ?new Date(+old+Math.max(0,current.cutoff-+current.start)):now;
  const prior=measure(tasks,old,period,cutoff);
  return {current,prior};
}

function Plot({date,period,items,top=442,line=false}:{
  date:Date;period:Period;items:Task[];top?:number;line?:boolean;
}){
  const {unit}=useDesign();
  const points=useMemo(()=>{
    const now=Date.now(),groups=seriesGroups(date,period);
    const stats=measure(items,date,period);
    return groups.map(({label,start},i)=>{
      const next=groups[i+1]?.start??shiftPeriod(date,period,1);
      const until=Math.min(now,+next-1);
      const made=stats.made.filter(t=>t.createdAt>=+start&&t.createdAt<=until).length;
      const done=stats.completed.filter(t=>(t.completedAt??0)>=+start&&(t.completedAt??0)<=until).length;
      const cohort=stats.made.filter(t=>t.createdAt<=until);
      const finished=cohort.filter(t=>t.completedAt!==null&&t.completedAt<=until).length;
      return {label,made,done,value:cohort.length&&now>=+start?finished/cohort.length*100:null};
    });
  },[date,items,period]);
  const steps=line?4:(period==='year'?4:Math.min(5,Math.max(1,...points.flatMap(p=>[p.made,p.done]))));
  const max=line?100:Math.max(steps,Math.ceil(Math.max(0,...points.flatMap(p=>[p.made,p.done]))/steps)*steps);
  const h=line?150:84, gap=325/points.length, x=(i:number)=>28+(i+.5)*gap;
  const labelFont=period==='year'?9.5:10;
  const values=points.map((p,i)=>p.value===null?null:[x(i),h-p.value/max*h] as const).filter(v=>v!==null);
  const path=values.map(([xv,yv],i)=>(i?'L':'M')+xv+' '+yv).join(' ');
  return <At x={24} y={top-6} w={352} h={h+47}>
    <Svg width={unit(352)} height={unit(h+47)} viewBox={'0 -6 352 '+(h+47)} accessibilityLabel={line?'Tamamlanma oranı grafiği':'Oluşturulan ve tamamlanan görev grafiği'}>
      {Array.from({length:steps+1},(_,i)=>{
        const y=h-i*h/steps,n=Math.round(i*max/steps);
        return <SvgTextRow key={i} y={y} value={line?'%'+n:String(n)}/>;
      })}
      {!line&&points.map((p,i)=>{
        const bar=period==='year'?5.5:9,bx=x(i),made=p.made/max*h,done=p.done/max*h;
        return <SvgBar key={p.label} x={bx} y={h} w={bar} made={made} done={done}/>;
      })}
      {line&&values.length>=1&&<>
        {values.length>1&&<Path d={'M'+values[0]![0]+' '+h+' L'+values.map(p=>p.join(' ')).join(' L')+
          ' L'+values[values.length-1]![0]+' '+h+' Z'} fill="#233A2E"/>}
        <Path d={path} fill="none" stroke={C.green} strokeWidth={2.5}/>
        {values.map(([cx,cy],i)=><Circle key={i} cx={cx} cy={cy} r={3.1} fill={C.green}/>)}
      </>}
      {points.map((p,i)=><SvgText key={p.label} fill={C.dim} fontFamily="PlexMono" fontSize={labelFont}
        textAnchor="middle" x={x(i)} y={h+16}>{p.label}</SvgText>)}
      {!line&&<>
        <Rect x={0} y={h+30} width={7} height={7} rx={1.5} fill="#AAAAAA"/>
        <SvgText x={12} y={h+37} fill={C.dim} fontFamily="PlexMedium" fontSize={10.5}>Oluşturulan</SvgText>
        <Rect x={108} y={h+30} width={7} height={7} rx={1.5} fill={C.green}/>
        <SvgText x={120} y={h+37} fill={C.dim} fontFamily="PlexMedium" fontSize={10.5}>Tamamlanan</SvgText>
      </>}
    </Svg>
  </At>;
}
function SvgTextRow({y,value}:{y:number;value:string}){
  return <>
    <SvgLine x1={28} x2={352} y1={y} y2={y} stroke={C.line} strokeWidth={.8}/>
    <SvgText x={0} y={y+3} fill={C.dim} fontFamily="PlexMono" fontSize={9.5}>{value}</SvgText>
  </>;
}
function SvgBar({x,y,w,made,done}:{x:number;y:number;w:number;made:number;done:number}){
  return <>
    {made>0&&<Rect x={x-w-2} y={y-made} width={w} height={made} rx={1.2} fill="#AAAAAA"/>}
    {done>0&&<Rect x={x+1.5} y={y-done} width={w} height={done} rx={1.2} fill={C.green}/>}
  </>;
}

export const AnalyticsPanel=memo(function AnalyticsPanel({tasks,nav,projectId,archived=false}:{tasks:Task[];nav:Nav;projectId?:string;archived?:boolean}){
  const [period,setPeriod]=useState<Period>('week');
  const [date,setDate]=useState(()=>new Date());
  const m=useMemo(()=>compare(tasks,date,period,new Date()),[tasks,date,period]);
  const {current,prior}=m;
  const madeDelta=current.made.length-prior.made.length,doneDelta=current.completed.length-prior.completed.length;
  const delta=(n:number)=>(n>=0?'+':'')+n+' görev';
  const periodIndex=PERIODS.findIndex(v=>v.value===period);
  return <>
    <Segments y={228} items={PERIODS.map(p=>p.label)} active={periodIndex}
      onChange={i=>{setPeriod(PERIODS[i]!.value);setDate(new Date());}}/>
    <Range y={294} label={periodLabel(date,period)} back={()=>setDate(d=>shiftPeriod(d,period,-1))}
      next={()=>setDate(d=>shiftPeriod(d,period,1))}/>
    <Line y={310}/>
    <T y={355} size={39} weight="semi">{current.made.length}</T>
    <T y={376} size={12} weight="medium" col={C.soft}>Oluşturulan</T>
    {!projectId&&<T x={132} y={346} w={52} align="right" size={10} weight="medium" col={C.green}>{delta(madeDelta)}</T>}
    <Box x={199} y={324} w={.75} h={51} fill={C.line}/>
    <T x={210} y={355} size={39} weight="semi" col={C.green}>{current.completed.length}</T>
    <T x={210} y={376} size={12} weight="medium" col={C.soft}>Tamamlanan</T>
    {!projectId&&<T x={315} y={346} w={58} align="right" size={10} weight="medium" col={C.green}>{delta(doneDelta)}</T>}
    {!projectId&&<T x={110} w={266} align="right" y={387} size={9.5} col={C.dim}>Önceki dönemin aynı kısmına göre</T>}
    <Line y={398}/>
    <Section y={419} title="Görev hareketi" meta={period==='year'?'Ocak - Aralık':undefined}/>
    <Plot date={date} period={period} items={tasks}/>
    <Line y={575}/>
    <T y={609} size={19} weight="semi">{current.activeDays} gün</T>
    <T y={628} size={11} col={C.dim}>Aktif gün</T>
    <T x={147} y={609} size={19} weight="semi">{current.completed.length?toDashes(current.average)+' gün':'—'}</T>
    <T x={147} y={628} size={11} col={C.dim}>Ort. bitirme</T>
    {!projectId&&<>
      <T x={266} y={609} size={19} weight="semi">{current.projects} proje</T>
      <T x={266} y={628} size={11} col={C.dim}>Çalışılan proje</T>
    </>}
    <Line y={644}/>
    <Hit x={24} y={648} w={352} h={47} label="Tamamlanma oranı" action={()=>nav.open('ratio',{date:dayId(date),period,projectId:projectId??''})}>
      <T x={0} y={26} size={14} weight="semi">Tamamlanma oranı</T>
      <T x={261} y={26} w={70} align="right" size={14} weight="semi" col={C.green}>{current.rate===null?'—':'%'+current.rate}</T>
      <I x={344} y={21} name="right" col={C.dim} size={14}/>
    </Hit>
    {!projectId&&!archived&&<Action y={698} h={43} title="Haftalık bakış" icon="calendar-range" style="secondary" onPress={()=>nav.open('review')}/>}
  </>;
});

export function Ratio({nav,projectId,initialDate,initialPeriod}:{
  nav:Nav;projectId?:string;initialDate?:string;initialPeriod?:Period;
}){
  const data=useData();
  const [period,setPeriod]=useState<Period>(initialPeriod??'week');
  const [date,setDate]=useState(()=>initialDate?fromDay(initialDate):new Date());
  const tasks=useMemo(()=>projectId?data.tasks.filter(t=>t.projectId===projectId):data.tasks,[projectId,data.tasks]);
  const {current,prior}=useMemo(()=>compare(tasks,date,period,new Date()),[tasks,date,period]);
  const change=current.rate!==null&&prior.rate!==null?current.rate-prior.rate:null;
  return <Frame bodyHeight={769}>
    <Top title="İstatistikler" back={nav.back}/>
    <Heading title="Tamamlanma oranı" y={118} size={34}/>
    <Segments y={151} items={PERIODS.map(p=>p.label)} active={PERIODS.findIndex(x=>x.value===period)}
      onChange={i=>{setPeriod(PERIODS[i]!.value);setDate(new Date());}}/>
    <Range y={214} label={periodLabel(date,period)} back={()=>setDate(d=>shiftPeriod(d,period,-1))}
      next={()=>setDate(d=>shiftPeriod(d,period,1))}/>
    <Line y={231}/>
    <T y={299} size={57} weight="semi" col={C.green}>{current.rate===null?'—':'%'+current.rate}</T>
    {change!==null&&<>
      <T x={220} y={270} w={156} align="right" size={14} weight="semi" col={C.green}>{change>=0?'+':''}{change} puan</T>
      <T x={163} y={291} w={213} align="right" size={11} col={C.dim}>Önceki dönemin aynı kısmına göre</T>
    </>}
    <T x={25} y={331} w={351} size={14} col={C.soft}>
      {current.made.length?'Bu dönemde açılan '+current.made.length+' görevin '+current.cohort+' tanesi tamamlandı.':'Bu dönemde görev açılmadı.'}
    </T>
    <Line y={355}/>
    <Section y={390} title="Oranın değişimi"/>
    <Plot date={date} period={period} items={tasks} line top={415}/>
    <Line y={613}/>
    <T y={649} size={16} weight="semi">Nasıl hesaplanır?</T>
    <T y={674} w={350} size={13} col={C.soft} lines={3}>
      Seçili dönemde açılan görevlerden, dönem sonuna kadar bitenlerin payı. Sonuç gün bazında birikir.
    </T>
  </Frame>;
}

function useDailyCounts(tasks:Task[]){
  return useMemo(()=>{
    const counts=new Map<string,number>();
    for(const t of tasks)if(t.completedAt!==null){const id=dayId(t.completedAt);counts.set(id,(counts.get(id)??0)+1);}
    return counts;
  },[tasks]);
}

const WorkMap=memo(function WorkMap({counts,choose,history}:{
  counts:Map<string,number>;choose:(d:string)=>void;history:()=>void;
}){
  const [year,setYear]=useState(true),[window,setWindow]=useState(3),[selected,setSelected]=useState(dayId);
  const {unit}=useDesign();
  const current=fromDay(dayId()),earliest=days(current,-364),weeks=year?(window===0?14:13):12;
  const closer=monday(current),start=days(closer,-7*((year?3-window:0)*13+weeks-1));
  const activeYear=new Set([...counts.keys()].filter(id=>id>=dayId(earliest)&&id<=dayId(current)));
  let run=0,longest=0,now=0;
  for(let i=0;i<365;i++){
    const id=dayId(days(earliest,i));
    run=activeYear.has(id)?run+1:0;
    if(run>longest)longest=run;
  }
  for(let day=activeYear.has(dayId(current))?current:days(current,-1);activeYear.has(dayId(day));day=days(day,-1))now++;
  const buckets=Array.from({length:weeks},(_,w)=>days(start,w*7));
  const last=days(start,weeks*7-1),rangeEnd=last>current?current:last;
  return <>
    <Segments y={190} items={['Son 12 hafta','Son 1 yıl']} active={year?1:0} onChange={i=>{setYear(i===1);setWindow(3);}}/>
    <Range y={263} label={dateSpan(start<earliest?earliest:start,rangeEnd)}
      back={()=>{if(year)setWindow(v=>Math.max(0,v-1));}} next={()=>{if(year)setWindow(v=>Math.min(3,v+1));}}/>
    {year&&<T x={100} y={284} w={200} align="center" size={10} weight="mono" col={C.dim}>Son 365 gün  /  {window+1} / 4</T>}
    <At x={24} y={298} w={352} h={165}>
      <Svg width={unit(352)} height={unit(165)} viewBox="0 0 352 165" accessibilityLabel="Çalışma haritası">
        {[0,2,4,6].map(i=><SvgText key={i} x={0} y={34+i*20.8} fontSize={10} fill={C.dim} fontFamily="PlexMono">{dayNames[i]}</SvgText>)}
        {buckets.map((week,i)=>{
          const pos=40+i*(weeks===14?22.5:24.4);
          return <WeekStrip key={dayId(week)} week={week} x={pos} startMonth={!i||week.getMonth()!==buckets[i-1]!.getMonth()}
            counts={counts} earliest={earliest} current={current} selected={selected} select={setSelected}/>;
        })}
      </Svg>
    </At>
    <T y={481} size={11} weight="medium" col={C.soft}>Görev / gün</T>
    {['0','1','2','3','4+'].map((v,i)=><At x={213+i*33} y={472} w={29} h={13} key={v}>
      <Box x={0} y={0} w={9} h={9} r={2} fill={C.heat[i]}/>
      <T x={13} y={9} size={10} weight="mono" col={C.soft}>{v}</T>
    </At>)}
    <Line y={502}/>
    {[[now,'Aktif seri'],[longest,'En uzun seri'],[activeYear.size,'Yıllık aktif gün']].map(([n,label],i)=>
      <At x={[24,146,265][i]} y={524} w={111} h={56} key={label}>
        <T x={0} y={21} size={22} weight="semi" col={i?C.white:C.green}>{n} gün</T>
        <T x={0} y={43} size={12} col={C.soft}>{label}</T>
      </At>)}
    <Line y={590}/>
    <Hit x={24} y={598} w={352} h={46} label="Seçili günü takvimde aç" action={()=>choose(selected)}>
      <I x={12} y={20} name="today" col={C.soft} size={19}/>
      <T x={31} y={25} size={14} weight="medium">{dayMonth(fromDay(selected))}</T>
      <T x={172} y={25} w={157} align="right" size={12} col={C.green}>{counts.get(selected)??0} görev tamamlandı</T>
      <I x={345} y={20} name="right" size={14} col={C.dim}/>
    </Hit>
    <Action y={677} title="Aktiviteleri gör" icon="list" style="secondary" onPress={history}/>
  </>;
});
function WeekStrip({week,x,startMonth,counts,earliest,current,selected,select}:{
  week:Date;x:number;startMonth:boolean;counts:Map<string,number>;earliest:Date;current:Date;selected:string;select:(d:string)=>void;
}){
  return <>
    {startMonth&&<SvgText x={x} y={10} fontFamily="PlexMono" fontSize={10} fill={C.dim}>{monthNames[week.getMonth()]}</SvgText>}
    {Array.from({length:7},(_,i)=>{
      const date=days(week,i),id=dayId(date),y=22+i*20.8;
      if(date<earliest||date>current)return null;
      return <Rect key={id} x={x-(selected===id?1:0)} y={y-(selected===id?1:0)} width={selected===id?18:16} height={selected===id?16:14} rx={3}
        fill={C.heat[Math.min(counts.get(id)??0,4)]} stroke={selected===id?C.white:undefined}
        strokeWidth={.7} onPress={()=>select(id)}/>;
    })}
  </>;
}

export function Activity({nav,initialTab}:{nav:Nav;initialTab?:number}){
  const data=useData();
  const today=dayId();
  const [tab,setTab]=useState(initialTab??0),[selection,setSelection]=useState(today),[projectId,setProject]=useState('');
  const [visited,setVisited]=useState(1<<(initialTab??0));
  const [month,setMonth]=useState(()=>fromDay(today)),[choose,setChoose]=useState(false),[undo,setUndo]=useState<Task|null>(null);
  const undoTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(undoTimer.current),[]);
  const all=useMemo(()=>projectId?data.tasks.filter(t=>t.projectId===projectId):data.tasks,[data.tasks,projectId]);
  const counts=useDailyCounts(all);
  const shown=useMemo(()=>todayTasks(all,selection),[all,selection]);
  const owners=useMemo(()=>new Map(data.projects.map(p=>[p.id,p])),[data.projects]);
  const done=shown.filter(t=>t.status==='done').length;
  const marks=useMemo(()=>{
    const map=new Map<string,'done'|'open'>();
    for(const t of all)if(t.dueOn)map.set(t.dueOn,'open');
    for(const id of counts.keys())map.set(id,'done');
    return map;
  },[all,counts]);
  const selectedProject=data.projects.find(p=>p.id===projectId);
  const calendarRows=Math.ceil(calendarCells(month).length/7),offset=calendarRows===6?30:0;
  const body=Math.max(748,450+offset+shown.length*54+31+(undo?50:0));
  function move(n:number){setMonth(d=>new Date(d.getFullYear(),d.getMonth()+n,1,12));}
  const selectTab=useCallback((next:number)=>{
    setVisited(previous=>previous|(1<<next));
    setTab(next);
  },[]);
  const chooseDay=useCallback((d:string)=>{setSelection(d);setMonth(fromDay(d));selectTab(0);},[selectTab]);
  const openHistory=useCallback(()=>nav.open('history',{projectId}),[nav,projectId]);
  function check(t:Task){
    if(owners.get(t.projectId)?.archivedAt!==null)return;
    const status=t.status==='done'?'todo':'done';
    void act(()=>setStatus(t.id,status),changed=>{
      if(changed)taskSound(status==='done'?'done':'move');
      setUndo(status==='done'?t:null);clearTimeout(undoTimer.current);
      if(status==='done')undoTimer.current=setTimeout(()=>setUndo(null),4500);
    });
  }
  return <Frame nav="activity" goTab={nav.goTab} bodyHeight={tab===0?body:748}>
    {!!(visited&1)&&<RetainedPanel visible={tab===0} keepLayout>
      <T y={213} size={21} weight="semi">{monthYear(month)}</T>
      <IconButton x={322} y={206} size={17} icon="back" onPress={()=>move(-1)} label="Önceki ay" col={C.soft}/>
      <IconButton x={365} y={206} size={17} icon="right" onPress={()=>move(1)} label="Sonraki ay" col={C.soft}/>
      <MonthGrid y={213} month={month} selection={selection} select={setSelection} marks={marks}/>
      <Line y={409+offset}/>
      <Section y={441+offset} title={dayMonth(fromDay(selection))+', '+new Intl.DateTimeFormat('tr-TR',{weekday:'long'}).format(fromDay(selection))}
        meta={done+' / '+shown.length+' tamamlandı'} metaColor={C.green}/>
      {shown.map((t,i)=><TaskRow y={450+offset+i*54} key={t.id} task={t} project={owners.get(t.projectId)?.name??''}
        meta={t.completedAt!==null&&dayId(t.completedAt)===selection?clockTime(t.completedAt):t.dueOn===today?'Bugün':undefined}
        onOpen={()=>nav.open('task',{id:t.id})} onCheck={()=>check(t)}/>)}
      {!shown.length&&<T y={473+offset} size={14} col={C.dim}>Bu gün için görev yok.</T>}
      {undo&&<Action y={465+offset+shown.length*54} title="Görev tamamlandı · Geri al" style="secondary"
        onPress={()=>{void act(()=>undoStatus(undo));setUndo(null);}}/>}
    </RetainedPanel>}
    {!!(visited&2)&&<RetainedPanel visible={tab===1} keepLayout>
      <WorkMap counts={counts} choose={chooseDay} history={openHistory}/>
    </RetainedPanel>}
    {!!(visited&4)&&<RetainedPanel visible={tab===2} keepLayout>
      <Hit x={24} y={177} w={352} h={39} label="Proje filtresi" action={()=>setChoose(true)}>
        <Box x={0} y={0} w={352} h={39} r={8} fill={C.surface} stroke={C.line}/>
        <I x={22} y={19} name="projects" col={C.soft} size={17}/>
        <T x={38} y={24} w={277} size={13} weight="medium">{selectedProject?.name??'Tüm projeler'}</T>
        <I x={332} y={19} name="down" size={16} col={C.dim}/>
      </Hit>
      <AnalyticsPanel key={projectId} tasks={all} nav={nav} projectId={projectId||undefined}/>
    </RetainedPanel>}
    <Top right={{icon:'sliders',label:'Projeye göre filtrele',action:()=>setChoose(true)}}/>
    <Heading title={tab===2?'İstatistikler':'Aktivite'} y={112} size={tab===2?38:42}/>
    <Tabs y={151} items={activityTabs} active={tab} onChange={selectTab}/>
    <ProjectPicker visible={choose} projects={[{id:'',name:'Tüm projeler'} as Project,...data.projects]}
      selected={projectId} close={()=>setChoose(false)} onSelect={setProject}/>
  </Frame>;
}

export function History({nav,projectId}:{nav:Nav;projectId?:string}){
  const data=useData(),{unit}=useDesign();
  const [filter,setFilter]=useState('Tümü');
  const taskMap=useMemo(()=>new Map(data.tasks.map(t=>[t.id,t])),[data.tasks]);
  const projectMap=useMemo(()=>new Map(data.projects.map(p=>[p.id,p])),[data.projects]);
  const rows=useMemo(()=>{
    const selected=data.activities.filter(a=>(!projectId||a.projectId===projectId)&&
      (filter==='Tümü'||(filter==='Tamamlanan'?a.type==='completed':filter==='Başlanan'?a.type==='started':a.type==='archived')));
    const groups=new Map<string,Entry[]>();
    for(const entry of selected){const date=dayId(entry.at),group=groups.get(date);if(group)group.push(entry);else groups.set(date,[entry]);}
    return [...groups.entries()].flatMap(([day,entries])=>[
      {key:day,day,count:entries.length,entry:null},...entries.map(entry=>({key:entry.id,day,count:0,entry})),
    ]);
  },[data.activities,filter,projectId]);
  return <Frame scroll={false}>
    <Top title="Harita" back={nav.back}/>
    <Heading title="Aktiviteler" y={121} size={39}/>
    <ChoiceRow y={149} items={['Tümü','Tamamlanan','Başlanan','Arşivlenen']} selected={[filter]} onChange={setFilter}/>
    <View style={{position:'absolute',top:unit(198),bottom:unit(15),width:'100%'}}>
      <FlashList data={rows} keyExtractor={r=>r.key} showsVerticalScrollIndicator={false}
        getItemType={r=>r.entry?'entry':'heading'} renderItem={({item})=>{
          if(!item.entry)return <View style={{height:unit(42)}}><Section y={25} title={dayMonth(fromDay(item.day))} meta={item.count+' hareket'}/></View>;
          const e=item.entry,t=e.taskId?taskMap.get(e.taskId):undefined,p=projectMap.get(e.projectId);
          const label=e.type==='completed'?'Tamamlandı':e.type==='started'?'Yapılıyor':'Arşivlendi';
          return <View style={{height:unit(53)}}>
            <Hit x={24} y={0} w={352} h={51} label={t?.title??p?.name??label}
              action={()=>t?nav.open('task',{id:t.id}):p?nav.open('archive-project',{id:p.id}):undefined}>
              <T x={0} y={21} size={11} weight="mono" col={C.dim}>{clockTime(e.at)}</T>
              {e.type==='completed'?<StateMark x={61} y={19} size={16} state="done"/>:
                <I x={61} y={19} name={e.type==='archived'?'archive':'board'} size={17} col={C.soft}/>}
              <T x={80} y={19} w={271} size={14} weight="medium">{t?.title??p?.name}</T>
              <T x={80} y={39} w={271} size={12} col={C.dim}>{label}{e.taskId?' · '+(p?.name??''):''}</T>
              <Line x={0} end={352} y={51}/>
            </Hit>
          </View>;
        }}
        ListEmptyComponent={<View style={{height:unit(70)}}><T y={32} w={352} col={C.dim}>Bu filtreye uyan hareket yok.</T></View>}/>
    </View>
  </Frame>;
}

export function WeeklyReview({nav}:{nav:Nav}){
  const data=useData();
  const goalInput=useRef<ComponentRef<typeof TextInput>>(null);
  const [week,setWeek]=useState(()=>days(monday(new Date()),-7));
  const [goal,setGoal]=useState(()=>data.reviews.find(r=>r.week===dayId(days(monday(new Date()),-7)))?.goal??'');
  const [projectId,setProject]=useState(()=>data.reviews.find(r=>r.week===dayId(days(monday(new Date()),-7)))?.projectId??'');
  const [showProjects,setShowProjects]=useState(false),[reschedule,setReschedule]=useState<Task>();
  const stats=useMemo(()=>measure(data.tasks,week,'week'),[data.tasks,week]);
  const last=dayId(stats.end);
  const open=data.tasks.filter(t=>t.status!=='done'&&t.dueOn!==null&&t.dueOn<=last)
    .sort((a,b)=>a.dueOn!.localeCompare(b.dueOn!));
  const height=Math.max(780,664+Math.max(0,open.length-1)*54+90);
  const upper=Math.max(453,405+open.length*54);
  const viewGoal=upper+53;
  const slide=(n:number)=>{
    const date=days(week,n*7),saved=data.reviews.find(r=>r.week===dayId(date));
    setWeek(date);setGoal(saved?.goal??'');setProject(saved?.projectId??'');
  };
  return <Frame bodyHeight={height}>
    <Top title="Aktivite" back={nav.back} right={{icon:'note',label:'Haftalık hedefi düzenle',action:()=>goalInput.current?.focus()}}/>
    <Heading title="Haftalık bakış" y={119} size={37}/>
    <Range y={160} label={periodLabel(week,'week')} back={()=>slide(-1)} next={()=>slide(1)}/>
    <Line y={177}/>
    {[[stats.completed.length,'Tamamlanan'],[stats.activeDays,'Aktif gün'],[stats.made.length,'Oluşturulan']].map(([n,l],i)=>
      <At x={[24,147,267][i]} y={198} w={111} h={55} key={l}>
        <T x={0} y={23} size={27} weight="semi" col={i?C.white:C.green}>{n}</T>
        <T x={0} y={45} size={12} weight="medium" col={C.soft}>{l}</T>
      </At>)}
    <Line y={268}/>
    <Section title="Devredenler" y={306} meta={open.length+' görev'}/>
    {open.map((t,i)=><TaskRow key={t.id} y={319+i*54} task={t} project={data.projects.find(p=>p.id===t.projectId)?.name??''}
      meta={t.dueOn?dayMonth(fromDay(t.dueOn)):undefined} onOpen={()=>nav.open('task',{id:t.id})} onCheck={()=>setReschedule(t)}/>)}
    {open[0]?<Action y={328+open.length*54} w={173} h={44} title="Yeniden planla" style="secondary" icon="today"
      onPress={()=>setReschedule(open[0])}/>:<T y={344} col={C.dim}>Devreden görev yok.</T>}
    <Line y={upper}/>
    <T y={viewGoal-18} size={18} weight="semi">Sonraki haftanın hedefi</T>
    <Box y={viewGoal} h={74} fill={C.surface} stroke={C.line} r={9}/>
    <At x={37} y={viewGoal+8} w={326} h={33}>
      <InlineInput ref={goalInput} accessibilityLabel="Hedef" value={goal} onChangeText={setGoal}
        placeholder="Bir hedef yaz" maxLength={240} style={{flex:1,textAlignVertical:'center'}}/>
    </At>
    <Hit x={24} y={viewGoal+41} w={352} h={33} label="Hedef için proje seç" action={()=>setShowProjects(true)}>
      <T x={13} y={12} size={12} col={C.dim}>{data.projects.find(p=>p.id===projectId)?.name??'Proje seç · İsteğe bağlı'}</T>
    </Hit>
    <Action y={Math.max(665,viewGoal+159)} h={50} title="Değerlendirmeyi kaydet"
      disabled={!goal.trim()} onPress={()=>void act(()=>saveReview(dayId(week),goal,projectId||null),nav.back)}/>
    <ProjectPicker visible={showProjects} projects={data.projects.filter(p=>p.archivedAt===null)} selected={projectId}
      close={()=>setShowProjects(false)} onSelect={setProject}/>
    <DatePicker visible={!!reschedule} value={reschedule?.dueOn??null} close={()=>setReschedule(undefined)}
      onChange={value=>{if(reschedule)void act(()=>setDue(reschedule.id,value));}}/>
  </Frame>;
}
