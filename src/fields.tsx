import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { fromDay, dayId, monthYear, type Project } from './model';
import { Action, At, Box, C, Hit, Sheet, T, Range, Section, useDesign } from './ui';

export const dayNames=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];

export function calendarCells(date:Date){
  const y=date.getFullYear(),m=date.getMonth();
  const first=new Date(y,m,1,12),count=new Date(y,m+1,0,12).getDate();
  const offset=(first.getDay()+6)%7;
  return Array.from({length:offset+count},(_,i)=>i<offset?null:new Date(y,m,i-offset+1,12));
}

export function MonthGrid({selection,month,select,y=213,compact=false,marks}:{
  selection:string|null;month:Date;select:(s:string)=>void;y?:number;compact?:boolean;
  marks?:Map<string,'done'|'open'>;
}){
  const stride=compact?29:29.8;
  return <>
    {dayNames.map((name,i)=><T key={name} x={24+i*50.6} w={48} y={y+34} size={10} weight="mono" col={C.dim} align="center">{name}</T>)}
    {calendarCells(month).map((date,k)=>{
      if(!date)return null;
      const key=dayId(date),x=24+(k%7)*50.6,row=Math.floor(k/7),selected=selection===key;
      const mark=marks?.get(key);
      return <Hit key={key} x={x} y={y+43+row*stride} w={48} h={29} label={key} selected={selected} action={()=>select(key)}>
        {selected&&<Box x={9} y={3} w={30} h={27} r={7} fill={C.white}/>}
        <T x={0} w={48} y={20} align="center" size={13}
          weight={selected?'semi':'medium'} col={selected?C.ink:C.white}>{date.getDate()}</T>
        {mark&&<Box x={22.4} y={24.5} w={3.2} h={3.2} r={1.6}
          fill={selected?'#294E3B':mark==='done'?C.green:'#8F9290'}/>}
      </Hit>;
    })}
  </>;
}

export function DatePicker({visible,value,close,onChange,title='Son tarih'}:{
  visible:boolean;value:string|null;close:()=>void;onChange:(s:string|null)=>void;title?:string;
}){
  const [month,setMonth]=useState(()=>value?fromDay(value):new Date());
  useEffect(()=>{if(visible)setMonth(value?fromDay(value):new Date());},[visible,value]);
  const go=(n:number)=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()+n,1,12));
  return <Sheet visible={visible} onClose={close} height={424}>
    <Section title={title} y={54}/>
    <Range y={100} label={monthYear(month)} back={()=>go(-1)} next={()=>go(1)}/>
    <MonthGrid y={108} month={month} selection={value} select={(d)=>{onChange(d);close();}} compact/>
    <Action y={350} title="Tarihi kaldır" onPress={()=>{onChange(null);close();}} style="secondary"/>
  </Sheet>;
}

export function ProjectPicker({visible,projects,selected,close,onSelect}:{
  visible:boolean;projects:Project[];selected:string;close:()=>void;onSelect:(id:string)=>void;
}){
  const {unit}=useDesign();
  const height=Math.min(480,114+projects.length*47);
  return <Sheet visible={visible} onClose={close} height={height}>
    <Section title="Proje seç" y={53}/>
    <At y={71} w={400} h={height-76}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {projects.map(p=><View key={p.id} style={{height:unit(47)}}>
          <Hit x={24} y={0} w={352} h={44} label={p.name} selected={p.id===selected}
            action={()=>{onSelect(p.id);close();}}>
            {p.id===selected&&<Box x={0} y={0} w={352} h={43} r={8} fill={C.raised}/>}
            <T x={12} y={28} w={320} weight="medium">{p.name}</T>
          </Hit>
        </View>)}
      </ScrollView>
    </At>
  </Sheet>;
}
