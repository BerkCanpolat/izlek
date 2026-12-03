import { useEffect, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform, Switch } from 'react-native';
import { experience, taskSound, type ExperienceSettings } from './native-experience';
import type { Nav } from './navigation';
import { useNotice } from './project-notice';
import { act } from './state';
import { Action, At, C, ChoiceRow, Frame, Heading, Line, MenuRow, Section, T, Top } from './ui';

const times=[['09.00',540],['09.30',570],['10.00',600],['11.00',660]] as const;
const initial:ExperienceSettings={reminders:true,permission:false,sounds:true,minute:570};

export function Experience({nav}:{nav:Nav}){
  const [settings,setSettings]=useState(initial);
  const [busy,setBusy]=useState(false);
  const notice=useNotice();
  useEffect(()=>{
    const refresh=()=>void experience?.settings().then(setSettings).catch(()=>undefined);
    refresh();
    const foreground=AppState.addEventListener('change',state=>{if(state==='active')refresh();});
    return ()=>foreground.remove();
  },[]);

  async function update(next:ExperienceSettings){
    const native=experience;
    if(!native||busy)return;
    setBusy(true);
    await act(async()=>{
      await native.configure(next.reminders,next.minute,next.sounds);
      return native.settings();
    },setSettings);
    setBusy(false);
  }

  async function allow(){
    if(busy||!experience)return;
    if(Platform.OS==='android'&&Number(Platform.Version)>=33){
      const result=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if(result!==PermissionsAndroid.RESULTS.GRANTED){await Linking.openSettings();return;}
      await update({...settings,reminders:true});
    }else await Linking.openSettings();
  }

  return <Frame bodyHeight={781}>
    <Top back={nav.back}/>
    <Heading title="Ayarlar" y={119} size={41}/>
    <Section title="Hatırlatmalar" y={172}/>
    <T y={202} w={275} size={14} weight="medium">Projelerine dön</T>
    <T y={224} w={265} size={12} col={C.soft} lines={3}>İki tam gün ara verdiğinde ve açık görevin varsa üçüncü sabah hatırlat.</T>
    <At x={320} y={181} w={56} h={59}>
      <Switch accessibilityLabel="Proje hatırlatmaları" value={settings.reminders} disabled={busy||!experience}
        trackColor={{false:C.line,true:'#3C5548'}} thumbColor={settings.reminders?C.green:C.dim}
        onValueChange={enabled=>void update({...settings,reminders:enabled})}/>
    </At>
    <T y={287} size={13} weight="medium" col={C.soft}>Hatırlatma saati</T>
    <ChoiceRow y={299} items={times.map(([label])=>label)} selected={times.filter(([,minute])=>minute===settings.minute).map(([label])=>label)}
      onChange={label=>{const entry=times.find(t=>t[0]===label);if(entry)void update({...settings,minute:entry[1]});}}/>
    <Action y={355} style="secondary" h={44} title={settings.permission?'Örnek bildirimi göster':'Bildirim iznini aç'}
      disabled={busy||!experience} onPress={()=>settings.permission?void act(()=>experience!.preview(),()=>notice({title:'Örnek bildirim gönderildi'})):void act(allow)}/>
    <Line y={425}/>
    <Section title="Ses" y={459}/>
    <T y={490} w={290} size={14} weight="medium">Görev sesleri</T>
    <T y={512} w={275} size={12} col={C.soft} lines={2}>Görev eklerken veya sütun değiştirirken kısa bir tık sesi çal.</T>
    <At x={320} y={470} w={56} h={55}>
      <Switch accessibilityLabel="Görev sesleri" value={settings.sounds} disabled={busy||!experience}
        trackColor={{false:C.line,true:'#3C5548'}} thumbColor={settings.sounds?C.green:C.dim}
        onValueChange={enabled=>void update({...settings,sounds:enabled})}/>
    </At>
    {settings.sounds&&<Action y={550} h={44} title="Sesi dinle" style="secondary" onPress={()=>taskSound('created')}/>}
    <Line y={618}/>
    <MenuRow y={635} title="Yerel yedek" icon="archive" onPress={()=>nav.open('backup')}/>
  </Frame>;
}
