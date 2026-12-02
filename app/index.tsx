import { useLocalSearchParams } from 'expo-router';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Today } from '../src/today';
import { useNav, type Nav } from '../src/navigation';
import { RetainedPanel, type RootTab } from '../src/ui';

export default function Index() {
  const {tab}=useLocalSearchParams<{tab?:string}>();
  const nav=useNav(true);
  const active:RootTab=tab==='projects'||tab==='archive'||tab==='activity'?tab:'today';
  const [opened,setOpened]=useState<RootTab[]>([active]);
  if(!opened.includes(active))setOpened([...opened,active]);
  return <View style={styles.page}>
    {opened.map(item=><RetainedPanel key={item} visible={item===active}>
      <TabScreen tab={item} nav={nav}/>
    </RetainedPanel>)}
  </View>;
}

const styles=StyleSheet.create({page:{flex:1}});

const TabScreen=memo(function TabScreen({tab,nav}:{tab:RootTab;nav:Nav}) {
  if(tab==='projects'||tab==='archive'){
    const { Archive, Projects }=require('../src/home') as typeof import('../src/home');
    return tab==='projects'?<Projects nav={nav}/>:<Archive nav={nav}/>;
  }
  if(tab==='activity'){
    const { Activity }=require('../src/activity') as typeof import('../src/activity');
    return <Activity nav={nav}/>;
  }
  return <Today nav={nav}/>;
});
