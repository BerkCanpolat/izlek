import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { Switch, View } from 'react-native';
import { mediaFolder, mediaSource } from './media';
import { newId, type Milestone, type Project } from './model';
import type { Nav } from './navigation';
import { createReadme, renderReadme, type ReadmeDocument } from './readme-document';
import { act, useData } from './state';
import { Action, C, Frame, Heading, IconButton, Top, Txt, useDesign } from './ui';
import { writeZip } from './zip-files';

async function shareReadme(document:ReadmeDocument){
  if(!await Sharing.isAvailableAsync())throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.');
  const slug=document.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i')
    .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,55)||'proje';
  const folder=new Directory(Paths.cache,'izlek-readme-'+newId());
  folder.create({intermediates:true});
  const target=new File(folder,slug+'-readme.zip');
  try {
    const images=document.logo?[document.logo,...document.images]:document.images;
    await writeZip(target,[
      {name:'README.md',source:renderReadme(document)},
      ...images.map(image=>({name:image.path,source:new File(mediaFolder,image.media.file)})),
    ]);
    await Sharing.shareAsync(target.uri,{mimeType:'application/zip',dialogTitle:'README paketini paylaş'});
  } catch(error){
    if(folder.exists)folder.delete();
    throw error;
  }
}

export function Readme({project,milestone,nav}:{project:Project;milestone?:Milestone;nav:Nav}){
  const data=useData(),{unit}=useDesign();
  const [issues,setIssues]=useState(true),[decisions,setDecisions]=useState(false),[busy,setBusy]=useState(false);
  const document=useMemo(()=>createReadme(project,data,milestone,issues,decisions),[project,data,milestone,issues,decisions]);
  async function exportFile(){
    if(busy)return;
    setBusy(true);
    await act(()=>shareReadme(document));
    setBusy(false);
  }
  return <Frame bodyHeight={750}>
    <Top back={nav.back} right={{icon:'edit',label:'README bilgilerini düzenle',action:()=>nav.open('project-docs',{id:project.id})}}/>
    <Heading title="README hazırla" subtitle={milestone?.name??project.name} y={118} size={37}/>
    <IconButton x={318} y={63} icon="download" label="README paketini paylaş" onPress={()=>void exportFile()}/>
    <View style={{paddingTop:unit(168),paddingHorizontal:unit(24),paddingBottom:unit(35),gap:unit(18)}}>
      <View style={{borderRadius:unit(11),borderColor:C.line,borderWidth:unit(.8),backgroundColor:C.surface,padding:unit(15),gap:unit(12)}}>
        <Txt size={14} weight="semi">Dışa aktarma içeriği</Txt>
        {[{label:'Hata kayıtlarını dahil et',checked:issues,change:setIssues},{label:'Proje kararlarını dahil et',checked:decisions,change:setDecisions}].map(item=>
          <View key={item.label} style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
            <Txt size={13} col={C.soft}>{item.label}</Txt>
            <Switch value={item.checked} onValueChange={item.change} accessibilityLabel={item.label}
              trackColor={{false:C.line,true:'#3C5548'}} thumbColor={item.checked?C.green:C.dim}/>
          </View>)}
        <Txt size={11.5} col={C.dim} lines={3}>ZIP paketinde README.md ve yüklediğin görsellerin dosyaları yer alır.</Txt>
      </View>
      <Txt size={13} weight="medium" col={C.dim}>GitHub önizlemesi</Txt>
      <View style={{borderRadius:unit(11),borderColor:C.line,borderWidth:unit(.8),padding:unit(16),gap:unit(16)}}>
        {document.logo&&<Image source={{uri:mediaSource(document.logo.media)}} contentFit="contain"
          style={{width:unit(64),height:unit(64),alignSelf:'center'}} accessibilityLabel={document.logo.name}/>}
        <Txt size={26} weight="semi" lines={3} style={{textAlign:'center'}}>{document.title}</Txt>
        {!!document.intro&&<Txt size={14} col={C.soft} lines={0}>{document.intro}</Txt>}
        {!!document.release&&<Txt size={13} col={C.soft} lines={2}>Sürüm · {document.release}</Txt>}
        {!!document.links.length&&<Txt size={13} col={C.sky}>{document.links.map(l=>l.label).join(' · ')}</Txt>}
        {document.blocks.filter(block=>block.lines.length||block.commands).map(block=>
          <View key={block.heading} style={{gap:unit(6)}}>
            <Txt size={16} weight="semi" lines={2}>{block.heading}</Txt>
            {block.lines.map((line,i)=><Txt key={i} size={13} col={C.soft} lines={0}>{block.list?'• ':''}{line}</Txt>)}
            {!!block.commands&&<Txt size={12} col={C.soft} weight="mono" lines={0}>{block.commands}</Txt>}
          </View>)}
        {!!document.images.length&&<View style={{gap:unit(9)}}>
          <Txt size={16} weight="semi">Ekran görüntüleri</Txt>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:unit(8)}}>
            {document.images.map(image=><Image key={image.path} source={{uri:mediaSource(image.media)}} contentFit="contain"
              accessibilityLabel={image.name} style={{width:unit(142),height:unit(116),backgroundColor:C.surface,borderRadius:unit(6)}}/>)}
          </View>
        </View>}
        {!!document.issues.length&&<View style={{gap:unit(10)}}>
          <Txt size={16} weight="semi" lines={2}>Karşılaşılan hatalar ve çözümler</Txt>
          {document.issues.map((entry,i)=><View key={i} style={{gap:unit(4)}}>
            <Txt size={14} weight="semi" lines={2}>{entry.title}</Txt>
            <Txt size={13} col={C.soft} lines={0}>{entry.problem}</Txt>
            <Txt size={13} col={C.green} lines={0}>{entry.solution||'Çözüm henüz kaydedilmedi.'}</Txt>
          </View>)}
        </View>}
      </View>
      <View style={{height:unit(55),marginHorizontal:-unit(24)}}>
        <Action y={0} title={busy?'Paket hazırlanıyor…':'ZIP dosyasını paylaş'} icon="upload"
          disabled={busy} onPress={()=>void exportFile()}/>
      </View>
    </View>
  </Frame>;
}
