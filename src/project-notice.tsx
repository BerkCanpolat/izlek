import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { C, Icon, Txt, useDesign } from './ui';

type Notice={title:string;detail?:string;danger?:boolean};
const NoticeContext=createContext<(notice:Notice)=>void>(()=>{});
export function useNotice(){return useContext(NoticeContext);}

export function ProjectNoticeProvider({children}:{children:ReactNode}){
  const [notice,setNotice]=useState<Notice|null>(null);
  const {bottom,unit}=useDesign();
  useEffect(()=>{
    if(!notice)return;
    const timeout=setTimeout(()=>setNotice(null),3300);
    return ()=>clearTimeout(timeout);
  },[notice]);

  return <NoticeContext.Provider value={setNotice}>
    <View style={styles.root}>
      {children}
      {notice&&<Animated.View entering={FadeInDown.duration(235)} exiting={FadeOutDown.duration(190)}
        pointerEvents="none" accessibilityLiveRegion="polite"
        style={[styles.toast,{bottom:bottom+unit(70),left:unit(24),right:unit(24),gap:unit(11),
          paddingHorizontal:unit(13),paddingVertical:unit(9),borderRadius:unit(10),
          borderColor:notice.danger?C.dangerLine:'#34463C',backgroundColor:notice.danger?'#2D1D1E':C.greenBg}]}>
        <Icon name={notice.danger?'trash':'check'} size={18} col={notice.danger?C.danger:C.green}/>
        <View style={styles.text}>
          <Txt size={13} weight="semi" col={notice.danger?C.danger:C.green}>{notice.title}</Txt>
          {!!notice.detail&&<Txt size={11.5} col={C.soft}>{notice.detail}</Txt>}
        </View>
      </Animated.View>}
    </View>
  </NoticeContext.Provider>;
}

const styles=StyleSheet.create({
  root:{flex:1},
  toast:{position:'absolute',flexDirection:'row',alignItems:'center',zIndex:20,elevation:5,borderWidth:StyleSheet.hairlineWidth},
  text:{flex:1,minWidth:0},
});
