import { Image } from 'expo-image';
import { useState } from 'react';
import { Keyboard } from 'react-native';
import { saveProjectDocs } from './db';
import { mediaSource, selectImages, storeMedia, type Picked } from './media';
import { emptyProjectDocs, projectCategories, projectPurposes, type Project, type ProjectDocs } from './model';
import type { Nav } from './navigation';
import { useNotice } from './project-notice';
import { act, useData } from './state';
import { Action, At, Box, C, Field, Frame, Heading, Hit, I, Line, Section, Sheet, T, Top, useDesign } from './ui';

type Attribute='purpose'|'category';
const attributeLabels={purpose:'Projeyi ne için yapıyorsun?',category:'Hangi alanda geliştiriyorsun?'};
const options={purpose:projectPurposes,category:projectCategories};

export function ProjectClassification({y,value,onChange}:{y:number;value:ProjectDocs;onChange:(value:ProjectDocs)=>void}){
  const [panel,setPanel]=useState<Attribute|null>(null);
  return <>
    <Field y={y} label={attributeLabels.purpose} value={value.purpose} placeholder="Proje amacını seç"
      onPress={()=>setPanel('purpose')}/>
    <Field y={y+77} label={attributeLabels.category} value={value.category} placeholder="Web, mobil, oyun…"
      onPress={()=>setPanel('category')}/>
    {panel&&<Sheet visible height={118+options[panel].length*48} onClose={()=>setPanel(null)}>
      <Section title={attributeLabels[panel]} y={52}/>
      {options[panel].map((item,i)=><Hit key={item} x={24} y={64+i*48} w={352} h={47}
        label={item} role="checkbox" selected={value[panel]===item} action={()=>{
          onChange({...value,[panel]:item});setPanel(null);
        }}>
        <T x={3} y={28} w={315} size={14} weight="medium">{item}</T>
        {value[panel]===item&&<I x={337} y={23} name="check" size={20} col={C.green}/>}
        <Line x={0} end={352} y={46}/>
      </Hit>)}
    </Sheet>}
  </>;
}

const questions:ReadonlyArray<{key:Exclude<keyof ProjectDocs,Attribute>;label:string;hint:string;multiline?:boolean}>=[
  {key:'goal',label:'Hangi sorunu çözüyor?',hint:'Projenin amacı veya ihtiyacı',multiline:true},
  {key:'audience',label:'Kimler için?',hint:'Projenin hedef kitlesi'},
  {key:'highlights',label:'Öne çıkan özellikler',hint:'Okuyucunun bilmesi gerekenleri satır satır yaz',multiline:true},
  {key:'usage',label:'Nasıl çalışır?',hint:'Temel işleyişi veya kullanım adımlarını yaz',multiline:true},
  {key:'requirements',label:'Gereksinimler',hint:'Örn. Node.js, Android 8+, SQLite'},
  {key:'installation',label:'Nasıl kurulur ve çalıştırılır?',hint:'Kurulum adımlarını veya komutları yaz',multiline:true},
  {key:'repository',label:'GitHub depo bağlantısı',hint:'https://github.com/…'},
  {key:'demo',label:'Canlı sürüm veya demo bağlantısı',hint:'https://…'},
];

export function ProjectDocumentationForm({value,initialLogo,storedLogo,back,save}:{
  value:ProjectDocs;initialLogo?:Picked;storedLogo?:string;back:()=>void;
  save:(docs:ProjectDocs,logo?:Picked)=>Promise<void>|void;
}){
  const {unit}=useDesign();
  const [draft,setDraft]=useState(value),[logo,setLogo]=useState(initialLogo),[busy,setBusy]=useState(false);
  const uri=logo?.uri??storedLogo;
  let fieldY=375;
  const fields=questions.map(q=>{
    const y=fieldY;
    fieldY+=q.multiline?115:78;
    return <Field key={q.key} y={y} label={q.label} value={draft[q.key]} placeholder={q.hint} maxLength={q.multiline?1800:300}
      h={q.multiline?82:49} multiline={q.multiline} literal={q.key==='installation'} url={q.key==='repository'||q.key==='demo'}
      onChange={value=>setDraft(prev=>({...prev,[q.key]:value}))}/>;
  });
  async function commit(){
    if(busy)return;
    Keyboard.dismiss();
    setBusy(true);
    await save(draft,logo);
    setBusy(false);
  }
  return <Frame bodyHeight={fieldY+90} keyboardShouldPersistTaps="always">
    <Top back={back} close/>
    <Heading title="README bilgileri" y={118} size={36}/>
    <ProjectClassification y={145} value={draft} onChange={setDraft}/>
    <Line y={293}/>
    <Box x={24} y={307} w={49} h={49} r={9} fill={C.raised} stroke={C.line}/>
    {uri?<At x={25} y={308} w={47} h={47} style={{borderRadius:unit(8),overflow:'hidden'}}>
      <Image source={{uri}} style={{width:'100%',height:'100%'}} contentFit="contain"/>
    </At>:<I x={48} y={331} name="image" col={C.soft} size={21}/>}
    <T x={85} y={328} w={145} size={14} weight="semi">Proje logosu</T>
    <T x={85} y={349} w={143} size={12} col={C.dim}>README başlığı</T>
    <Action x={234} y={310} w={142} h={43} title={uri?'Logoyu değiştir':'Logo ekle'} style="secondary"
      onPress={()=>void act(()=>selectImages(false),items=>{if(items[0])setLogo(items[0]);})}/>
    {fields}
    <Action y={fieldY+10} title="Bilgileri kaydet" disabled={busy} onPress={()=>void commit()}/>
  </Frame>;
}

export function ProjectDocsPage({project,nav}:{project:Project;nav:Nav}){
  const data=useData(),notice=useNotice();
  const logo=data.media.find(m=>m.kind==='logo'&&m.projectId===project.id);
  return <ProjectDocumentationForm value={data.projectDocs[project.id]??emptyProjectDocs}
    storedLogo={logo?mediaSource(logo):undefined} back={nav.back} save={async(docs,picked)=>{
      await act(async()=>{
        await saveProjectDocs(project.id,docs);
        if(picked)await storeMedia(picked,project.id,'logo',null,logo);
      },()=>{nav.back();notice({title:'README bilgileri kaydedildi'});});
    }}/>;
}
