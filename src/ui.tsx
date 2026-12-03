import type { ComponentRef, ReactNode, Ref } from 'react';
import { createContext, memo, useContext, useMemo, useState } from 'react';
import {
  Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
  type ScrollViewProps, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { KeyboardScroll, useKeyboardOverlap, VisibleInput } from './keyboard-scroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg,{ Circle, Path, Rect, SvgXml } from 'react-native-svg';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import glyphs from './icons.json';
import { technologyArt } from './technology-art';
import { technologyById } from './technologies';
import { shortDate, fromDay, type Task, type Status } from './model';

export const C={
  bg:'#0E0E0E',surface:'#181818',raised:'#242424',line:'#303030',ink:'#111111',
  white:'#F4F4F4',soft:'#BDBDBD',dim:'#989898',green:'#9FCEB4',greenBg:'#203129',
  danger:'#E1A29E',dangerBg:'#2B1B1C',dangerLine:'#493031',amber:'#DDB083',amberBg:'#35271D',amberLine:'#614735',sky:'#9FB5C7',gray:'#C1C4C7',heat:['#242424','#263D32','#3B614F','#5E977C','#9FCEB4'],
} as const;
export type IconName=keyof typeof glyphs;
type Weight='regular'|'medium'|'semi'|'bold'|'mono';
const fonts={regular:'Plex',medium:'PlexMedium',semi:'PlexSemi',bold:'PlexBold',mono:'PlexMono'};
type Metrics={scale:number;height:number;bottom:number;unit:(n:number)=>number};
const Design=createContext<Metrics>({scale:1,height:830,bottom:24,unit:(n)=>n});

export function DesignProvider({children}:{children:ReactNode}) {
  const {width,height}=useWindowDimensions();
  const insets=useSafeAreaInsets();
  const metrics=useMemo(()=>{
    const scale=width/400;
    return {scale,height:height/scale,bottom:Math.max(insets.bottom,8),unit:(n:number)=>n*scale};
  },[width,height,insets.bottom]);
  return <Design.Provider value={metrics}>{children}</Design.Provider>;
}
export function useDesign(){return useContext(Design);}
const staticStyles=StyleSheet.create({
  fill:{flex:1,backgroundColor:C.bg},
  hidden:{opacity:0},
  collapsed:{display:'none'},
  pressVisible:{opacity:0.73},
  absolute:{position:'absolute'},
});

export function RetainedPanel({visible,keepLayout=false,children}:{visible:boolean;keepLayout?:boolean;children:ReactNode}) {
  return <View style={[StyleSheet.absoluteFill,!visible&&(keepLayout?staticStyles.hidden:staticStyles.collapsed)]}
    pointerEvents={visible?'auto':'none'} accessibilityElementsHidden={!visible}
    importantForAccessibility={visible?'auto':'no-hide-descendants'}>{children}</View>;
}

type Shape={d?:string;fill?:string|null;stroke?:string|null;w?:number;cx?:number;cy?:number;r?:number;
  x?:number;y?:number;width?:number;height?:number;rx?:number};
function color(actual:string|null|undefined,fallback:string){return actual==='currentColor'?fallback:actual??'none';}
export const Icon=memo(function Icon({name,size=20,col=C.white,filled=false}:{name:IconName;size?:number;col?:string;filled?:boolean}){
  const {unit}=useDesign();
  const shapes:Shape[]=glyphs[name];
  return <Svg width={unit(size)} height={unit(size)} viewBox="0 0 24 24" accessible={false}>
    {shapes.map((s,i)=>{
      const attrs={fill:filled&&name==='star'?col:color(s.fill,col),stroke:color(s.stroke,col),strokeWidth:s.w,
        strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
      if(s.d) return <Path key={i} d={s.d} {...attrs}/>;
      if(s.cx!==undefined) return <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} {...attrs}/>;
      return <Rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} {...attrs}/>;
    })}
  </Svg>;
});

export function Logo({size=27}:{size?:number}) {
  const {unit}=useDesign();
  return <Svg width={unit(size)} height={unit(size)} viewBox="0 0 108 108" accessible={false}>
    <Rect width={108} height={108} rx={27} fill={C.white}/>
    <Path d="M29.16 75.6 H46.44 V47.52 H75.6" stroke={C.ink} strokeWidth={8.1}
      strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    <Circle cx={75.6} cy={47.52} r={8.1} fill={C.ink}/>
    <Circle cx={46.44} cy={27} r={5.184} fill={C.ink}/>
  </Svg>;
}

export const Brand=memo(function Brand({id,size=16}:{id:string;size?:number}){
  const tech=technologyById.get(id);
  const {unit}=useDesign();
  if(!tech)return null;
  const artwork=technologyArt[id];
  if(artwork)return <SvgXml xml={artwork} width={unit(size)} height={unit(size)} accessible={false}/>;
  return <Svg width={unit(size)} height={unit(size)} viewBox="0 0 24 24" accessible={false}>
    {tech.paths.map((d,i)=><Path key={i} d={d} fill={tech.hex} fillRule="evenodd"/>)}
  </Svg>;
});

export function At({x=0,y,w,h,children,style,pointerEvents}:{
  x?:number;y:number;w?:number;h?:number;children?:ReactNode;style?:ViewStyle;
  pointerEvents?:'auto'|'none'|'box-none'|'box-only';
}) {
  const {unit}=useDesign();
  return <View pointerEvents={pointerEvents} style={[staticStyles.absolute,
    {left:unit(x),top:unit(y),width:w===undefined?undefined:unit(w),height:h===undefined?undefined:unit(h)},style]}>{children}</View>;
}

export function Txt({children,size=15,weight='regular',col=C.white,style,lines=1}:{
  children:ReactNode;size?:number;weight?:Weight;col?:string;style?:TextStyle;lines?:number;
}){
  const {unit}=useDesign();
  return <Text allowFontScaling={false} numberOfLines={lines}
    style={[{fontFamily:fonts[weight],fontSize:unit(size),lineHeight:unit(size*1.27),
      includeFontPadding:false,color:col},style]}>{children}</Text>;
}

export function T({x=24,y,w,size=15,weight,col,align='left',children,tracking,lines,strike=false}:{
  x?:number;y:number;w?:number;size?:number;weight?:Weight;col?:string;align?:TextStyle['textAlign'];
  children:ReactNode;tracking?:number;lines?:number;strike?:boolean;
}){
  const {unit}=useDesign();
  return <Txt size={size} weight={weight} col={col} lines={lines}
    style={{position:'absolute',pointerEvents:'none',left:unit(x),top:unit(y-size*.99),
      width:w===undefined?undefined:unit(w),textAlign:align,textDecorationLine:strike?'line-through':'none',
      letterSpacing:tracking===undefined?undefined:unit(tracking)}}>{children}</Txt>;
}

export function Box({x=24,y,w=352,h,fill,stroke,r=0,border=.8,children}:{
  x?:number;y:number;w?:number;h:number;fill?:string;stroke?:string;r?:number;border?:number;children?:ReactNode;
}){
  const {unit}=useDesign();
  return <At x={x} y={y} w={w} h={h} style={{backgroundColor:fill,borderColor:stroke,
    borderWidth:stroke?unit(border):0,borderRadius:unit(r)}}>{children}</At>;
}

export function Line({y,x=24,end=376,color=C.line}:{y:number;x?:number;end?:number;color?:string}){
  return <Box x={x} y={y} w={end-x} h={.8} fill={color}/>;
}
export function Progress({x=24,y,w=352,value,col=C.white,height=4}:{x?:number;y:number;w?:number;value:number;col?:string;height?:number}){
  return <>
    <Box x={x} y={y} w={w} h={height} r={height/2} fill={C.line}/>
    {value>0&&<Box x={x} y={y} w={w*Math.min(1,value)} h={height} r={height/2} fill={col}/>}
  </>;
}

export function I({x,y,name,size=20,col,filled}:{x:number;y:number;name:IconName;size?:number;col?:string;filled?:boolean}){
  return <At x={x-size/2} y={y-size/2} w={size} h={size} pointerEvents="none">
    <Icon name={name} size={size} col={col} filled={filled}/>
  </At>;
}

export function Hit({x,y,w,h,label,action,onLongPress,children,selected,role='button'}:{
  x:number;y:number;w:number;h:number;label:string;action:()=>void;onLongPress?:()=>void;children?:ReactNode;
  selected?:boolean;role?:'button'|'tab'|'checkbox';
}){
  const {unit}=useDesign();
  return <Pressable accessibilityRole={role} accessibilityLabel={label}
    accessibilityState={role==='checkbox'?{checked:selected}:{selected}}
    accessibilityActions={onLongPress?[{name:'longpress',label:'Seçenekleri aç'}]:undefined}
    onAccessibilityAction={onLongPress?e=>{if(e.nativeEvent.actionName==='longpress')onLongPress();}:undefined}
    onPress={action} onLongPress={onLongPress} style={({pressed})=>[
      staticStyles.absolute,{left:unit(x),top:unit(y),width:unit(w),height:unit(h)},pressed&&staticStyles.pressVisible,
    ]}>{children}</Pressable>;
}

export function IconButton({x,y,icon,label,onPress,col,size=21,filled}:{
  x:number;y:number;icon:IconName;label:string;onPress:()=>void;col?:string;size?:number;filled?:boolean;
}){
  return <Hit x={x-24} y={y-24} w={48} h={48} label={label} action={onPress}>
    <I x={24} y={24} name={icon} col={col} size={size} filled={filled}/>
  </Hit>;
}

export function Top({title,back,close,right,right2}:{
  title?:string;back?:()=>void;close?:boolean;
  right?:{icon:IconName;label:string;action:()=>void;filled?:boolean};
  right2?:{icon:IconName;label:string;action:()=>void;filled?:boolean};
}){
  return <>
    {back&&<IconButton x={28} y={63} icon={close?'close':'back'} label={close?'Kapat':'Geri'} onPress={back} size={23}/>}
    {title&&<T x={80} y={69} w={240} align="center" size={15} weight="semi">{title}</T>}
    {right&&<IconButton x={372} y={63} icon={right.icon} label={right.label} onPress={right.action} filled={right.filled}/>}
    {right2&&<IconButton x={322} y={63} icon={right2.icon} label={right2.label} onPress={right2.action} filled={right2.filled} col={C.soft}/>}
  </>;
}

export function Heading({title,y=118,size=40,subtitle}:{title:string;y?:number;size?:number;subtitle?:string}){
  return <>
    <T y={y} size={size} weight="semi" w={352}>{title}</T>
    {subtitle&&<T x={25} y={y+26} size={14} col={C.soft} w={351}>{subtitle}</T>}
  </>;
}

export function Section({title,y,meta,metaColor=C.soft}:{title:string;y:number;meta?:string;metaColor?:string}){
  return <>
    <T y={y} size={18} weight="semi" w={238}>{title}</T>
    {meta&&<T x={220} w={156} align="right" y={y} size={12} weight="medium" col={metaColor}>{meta}</T>}
  </>;
}

export function Action({x=24,y,w=352,h=48,title,onPress,style='primary',icon,disabled=false}:{
  x?:number;y:number;w?:number;h?:number;title:string;onPress:()=>void;style?:'primary'|'secondary'|'quiet'|'sage';
  icon?:IconName;disabled?:boolean;
}){
  const {unit}=useDesign();
  const fill=style==='primary'?C.white:style==='secondary'?C.surface:style==='sage'?C.greenBg:'transparent';
  const col=style==='primary'?C.ink:style==='sage'?C.green:style==='quiet'?C.soft:C.white;
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} accessibilityLabel={title}
    onPress={onPress} style={({pressed})=>[staticStyles.absolute,{left:unit(x),top:unit(y),width:unit(w),height:unit(h),
      borderRadius:unit(10),backgroundColor:fill,borderWidth:style==='secondary'?unit(.8):0,borderColor:C.line,
      alignItems:'center',justifyContent:'center',flexDirection:'row',gap:unit(8)},(pressed||disabled)&&staticStyles.pressVisible]}>
    {icon&&<Icon name={icon} size={18} col={col}/>}<Txt size={15} weight="semi" col={col}>{title}</Txt>
  </Pressable>;
}

export function Tabs({y,items,active,onChange,x=24,w=352}:{y:number;items:readonly string[];active:number;onChange:(i:number)=>void;x?:number;w?:number}){
  const part=w/items.length;
  return <>
    <Line y={y+14} x={x} end={x+w}/>
    {items.map((item,i)=>{
      const selected=i===active;
      return <Hit key={item} x={x+i*part} y={y-27} w={part} h={42} label={item} action={()=>onChange(i)} role="tab" selected={selected}>
        <T x={0} w={part} y={27} align="center" size={14} weight={selected?'semi':'medium'} col={selected?C.white:C.dim}>{item}</T>
        {selected&&<Box x={8} y={39} w={part-16} h={2} r={1} fill={C.white}/>}
      </Hit>;
    })}
  </>;
}

export function Segments({y,items,active,onChange,x=24,w=352}:{y:number;items:readonly string[];active:number;onChange:(i:number)=>void;x?:number;w?:number}){
  const part=(w-8)/items.length;
  return <>
    <Box x={x} y={y} w={w} h={40} r={9} fill={C.surface}/>
    {items.map((item,i)=><Hit key={i} x={x+4+i*part} y={y+2} w={part} h={36}
      label={item} role="tab" selected={i===active} action={()=>onChange(i)}>
      {i===active&&<Box x={0} y={2} w={part} h={32} r={6} fill={C.raised} stroke={C.line} border={.65}/>}
      <T x={0} w={part} y={23} align="center" size={13} weight={i===active?'semi':'medium'} col={i===active?C.white:C.soft}>{item}</T>
    </Hit>)}
  </>;
}

export function ChoiceRow({y,items,x=24,w=352,selected,onChange,ids}:{y:number;items:readonly string[];x?:number;w?:number;
  selected:readonly string[];onChange:(value:string)=>void;ids?:readonly string[];
}){
  const {unit}=useDesign();
  return <At x={x} y={y} w={w} h={36} style={{flexDirection:'row',gap:unit(6)}}>
    {items.map((item,i)=>{
      const value=ids?.[i]??item,on=selected.includes(value);
      return <Pressable key={value} accessibilityRole="checkbox" accessibilityState={{checked:on}} onPress={()=>onChange(value)}
        style={({pressed})=>[{height:unit(32),paddingHorizontal:unit(13),borderRadius:unit(16),flexShrink:1,minWidth:0,
          justifyContent:'center',backgroundColor:on?C.white:C.surface,borderColor:C.line,borderWidth:on?0:unit(.75)},
          pressed&&staticStyles.pressVisible]}>
        <Txt size={12} weight="medium" col={on?C.ink:C.soft}>{item}</Txt>
      </Pressable>;
    })}
  </At>;
}

export function TagRow({x=24,y,labels}:{x?:number;y:number;labels:readonly string[]}){
  const {unit}=useDesign();
  return <At x={x} y={y} style={{flexDirection:'row',gap:unit(6)}}>
    {labels.map(label=><View key={label} style={{height:unit(19),paddingHorizontal:unit(9.5),borderRadius:unit(4),
      backgroundColor:C.raised,borderWidth:unit(.65),borderColor:C.line,justifyContent:'center'}}>
      <Txt size={10.5} weight="medium" col={C.soft}>{label}</Txt>
    </View>)}
  </At>;
}

export function StateMark({x,y,state,size=18}:{x:number;y:number;state:Status;size?:number}){
  const {unit}=useDesign();
  return <At x={x-size/2} y={y-size/2} w={size} h={size} pointerEvents="none">
    {state==='done'?<View style={{width:unit(size),height:unit(size),borderRadius:unit(5),backgroundColor:C.greenBg,alignItems:'center',justifyContent:'center'}}>
      <Icon name="check" size={size} col={C.green}/>
    </View>:state==='doing'?<Svg width={unit(size)} height={unit(size)} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="10.2" fill="none" stroke="#505050" strokeWidth="1.65"/>
      <Path d="M11.1 1.8 A10.2 10.2 0 0 1 15.4 21.6" fill="none" stroke={C.white} strokeWidth="2.6" strokeLinecap="round"/>
    </Svg>:<View style={{width:unit(size),height:unit(size),borderRadius:unit(4),borderColor:'#7C7C7C',borderWidth:unit(1.2)}}/>}
  </At>;
}

export function TaskRow({y,task,project,meta,metaColor=C.dim,onOpen,onCheck,divider=true}:{
  y:number;task:Task;project:string;meta?:string;metaColor?:string;onOpen:()=>void;onCheck:()=>void;divider?:boolean;
}){
  return <At y={y} w={400} h={54}>
    <Hit x={12} y={0} w={46} h={52} label={task.title+' durumunu değiştir'} action={onCheck} role="checkbox" selected={task.status==='done'}>
      <StateMark x={23} y={25} state={task.status}/>
    </Hit>
    <Hit x={58} y={0} w={318} h={52} label={task.title} action={onOpen}>
      <T x={0} w={meta?236:300} y={21} size={15} weight="medium" strike={task.status==='done'} col={task.status==='done'?C.soft:C.white}>{task.title}</T>
      <T x={0} y={40} size={12} col={C.dim} w={276}>{project}</T>
      {meta?<T x={245} y={22} w={73} size={11} col={metaColor} weight="mono" align="right">{meta}</T>
        :<I x={311} y={24} name="right" size={14} col={C.dim}/>}
    </Hit>
    {divider&&<Line y={53}/>}
  </At>;
}

export function Field({x=24,y,w=352,h=49,label,value,onChange,placeholder,multiline,maxLength=240,onPress,literal=false,url=false}:{
  x?:number;y:number;w?:number;h?:number;label:string;value:string;onChange?:(v:string)=>void;
  placeholder?:string;multiline?:boolean;maxLength?:number;onPress?:()=>void;literal?:boolean;url?:boolean;
}){
  const {unit}=useDesign();
  const style:TextStyle={fontFamily:fonts.medium,fontSize:unit(15),color:C.white,includeFontPadding:false,
    paddingHorizontal:unit(13),paddingTop:multiline?unit(12):0,textAlignVertical:multiline?'top':'center'};
  return <>
    <T x={x} y={y} w={w} size={12} weight="medium" col={C.soft}>{label}</T>
    <Box x={x} y={y+10} w={w} h={h} fill={C.bg} stroke={C.line} r={8}/>
    {onPress?<Hit x={x} y={y+10} w={w} h={h} label={label} action={onPress}>
      <T x={13} y={h/2+5} size={15} weight="medium" col={value?C.white:C.dim} w={w-20}>{value||placeholder}</T>
    </Hit>:<At x={x} y={y+10} w={w} h={h}>
      <VisibleInput accessibilityLabel={label} allowFontScaling={false} placeholderTextColor={C.dim}
        maxLength={maxLength} placeholder={placeholder} value={value} onChangeText={onChange} multiline={multiline}
        autoCapitalize={literal||url?'none':undefined} autoCorrect={literal||url?false:undefined} keyboardType={url?'url':undefined}
        cursorColor={C.white} selectionColor="#526858" style={[{flex:1},style]}/>
    </At>}
  </>;
}

export function InlineInput({ref,style,...props}:TextInputProps&{ref?:Ref<ComponentRef<typeof TextInput>>}){
  const {unit}=useDesign();
  return <VisibleInput {...props} ref={ref} allowFontScaling={false} placeholderTextColor={C.dim} cursorColor={C.white}
    selectionColor="#526858" style={[{fontFamily:fonts.medium,fontSize:unit(15),color:C.white,includeFontPadding:false,padding:0},style]}/>;
}

export function MenuRow({y,icon,title,sub,trail,onPress,danger=false}:{y:number;icon:IconName;title:string;sub?:string;trail?:string;onPress:()=>void;danger?:boolean}){
  return <Hit x={24} y={y} w={352} h={55} label={title} action={onPress}>
    <I x={11} y={23} name={icon} size={21} col={danger?C.danger:C.soft}/>
    <T x={33} y={21} w={231} size={15} weight="medium" col={danger?C.danger:C.white}>{title}</T>
    {sub&&<T x={33} y={41} size={12} w={240} col={C.dim}>{sub}</T>}
    {trail?<T x={239} w={113} y={23} align="right" size={12} weight="medium" col={C.soft}>{trail}</T>
      :<I x={341} y={22} name="right" col={C.dim} size={16}/>}
    <Line x={0} end={352} y={54}/>
  </Hit>;
}

export function Range({y,label,back,next}:{y:number;label:string;back:()=>void;next:()=>void}){
  return <>
    <IconButton x={36} y={y-5} icon="back" label="Önceki dönem" onPress={back} size={17} col={C.soft}/>
    <T x={65} w={270} y={y} align="center" size={13} weight="medium">{label}</T>
    <IconButton x={365} y={y-5} icon="right" label="Sonraki dönem" onPress={next} size={17} col={C.soft}/>
  </>;
}

export function SearchBox({y,value,onChange,placeholder='Ara'}:{y:number;value:string;onChange:(s:string)=>void;placeholder?:string}){
  const {unit}=useDesign();
  return <>
    <Box y={y} h={47} r={9} fill={value?C.raised:C.surface} stroke={value?C.white:C.line}/>
    <I x={47} y={y+24} name="search" size={19} col={C.soft}/>
    <At x={65} y={y+1} w={value?272:303} h={45}>
      <InlineInput accessibilityLabel={placeholder} value={value} onChangeText={onChange} placeholder={placeholder}
        style={{flex:1,paddingHorizontal:unit(1)}} autoCapitalize="none" autoCorrect={false}/>
    </At>
    {!!value&&<IconButton x={352} y={y+24} icon="close" label="Aramayı temizle" onPress={()=>onChange('')} size={16} col={C.soft}/>}
  </>;
}

export const navTabs=[
  {id:'today',name:'Bugün',icon:'today'},{id:'projects',name:'Projeler',icon:'projects'},
  {id:'activity',name:'Aktivite',icon:'activity'},{id:'archive',name:'Arşiv',icon:'archive'},
] as const;
export type RootTab=(typeof navTabs)[number]['id'];
export type NavigateTab=(tab:RootTab)=>void;

export function Frame({children,nav,goTab,bodyHeight=748,scroll=true,...scrollProps}:{
  children:ReactNode;nav?:RootTab;goTab?:NavigateTab;bodyHeight?:number;scroll?:boolean;
} & Pick<ScrollViewProps,'keyboardShouldPersistTaps'>){
  const {unit,bottom}=useDesign();
  return <View style={staticStyles.fill}>
    {scroll?<KeyboardScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" {...scrollProps}
      contentContainerStyle={{minHeight:unit(bodyHeight),paddingBottom:nav?0:bottom}}>
      <View style={{minHeight:unit(bodyHeight),width:'100%'}}>{children}</View>
    </KeyboardScroll>:<View style={staticStyles.fill}>{children}</View>}
    {nav&&goTab&&<BottomTabs nav={nav} goTab={goTab}/>}
  </View>;
}

export const bottomTabsHeight=61;

export function BottomTabs({nav,goTab}:{nav:RootTab;goTab:NavigateTab}){
  const {unit,bottom}=useDesign();
  return <View style={{height:unit(bottomTabsHeight)+bottom,backgroundColor:C.bg,
    borderTopWidth:unit(.8),borderTopColor:C.line}}>
    {navTabs.map((tab,i)=>{
      const active=nav===tab.id;
      return <Hit x={i*100} y={0} w={100} h={bottomTabsHeight} key={tab.id} label={tab.name} role="tab" selected={active} action={()=>goTab(tab.id)}>
        {active&&<Box x={39} y={0} w={22} h={2} r={1} fill={C.white}/>}
        <I x={50} y={23} name={tab.icon} col={active?C.white:C.dim} size={22}/>
        <T x={0} y={47} w={100} align="center" size={11} weight={active?'semi':'medium'} col={active?C.white:C.soft}>{tab.name}</T>
      </Hit>;
    })}
  </View>;
}

export function Sheet({visible,onClose,height=526,children}:{visible:boolean;onClose:()=>void;height?:number;children:ReactNode}){
  return <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}
    statusBarTranslucent navigationBarTranslucent>
    {visible&&<SheetContents onClose={onClose} height={height}>{children}</SheetContents>}
  </Modal>;
}

function SheetContents({onClose,height,children}:{onClose:()=>void;height:number;children:ReactNode}){
  const {unit,bottom}=useDesign();
  const {top}=useSafeAreaInsets();
  const {viewport,overlap,measure}=useKeyboardOverlap();
  const [windowHeight,setWindowHeight]=useState(0);
  const contentHeight=unit(height)+bottom;
  const heightLimit=Math.max(unit(100),windowHeight-overlap-top-unit(10));

  return <GestureHandlerRootView style={{flex:1}}>
    <View ref={viewport} collapsable={false} style={{flex:1,justifyContent:'flex-end'}} onLayout={e=>{
      setWindowHeight(e.nativeEvent.layout.height);
      measure();
    }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Paneli kapat" onPress={onClose}
        style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(6,6,6,0.38)'}]}/>
      <View accessibilityViewIsModal style={{height:windowHeight?Math.min(contentHeight,heightLimit):contentHeight,
        marginBottom:overlap,backgroundColor:C.surface,borderTopLeftRadius:unit(22),borderTopRightRadius:unit(22),overflow:'hidden'}}>
        <KeyboardScroll avoidOverlap={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={{height:contentHeight}}>
            <Box x={176} y={10} w={48} h={4} r={2} fill="#5B5B5B"/>
            {children}
          </View>
        </KeyboardScroll>
      </View>
    </View>
  </GestureHandlerRootView>;
}

export function PushWarning({x,y,tilt=false}:{x:number;y:number;tilt?:boolean}){
  const {unit}=useDesign();
  return <At x={x} y={y} w={19} h={19} pointerEvents="none"
    style={{transform:[{rotate:tilt?'12deg':'0deg'}],borderRadius:unit(5),borderWidth:unit(.7),
      borderColor:C.amberLine,backgroundColor:C.amberBg}}>
    <T x={0} y={14} w={19} size={12} weight="bold" align="center" col={C.amber}>!</T>
  </At>;
}

export function dueText(t:Task,today:string){
  return t.dueOn===null?undefined:t.dueOn===today?'Bugün':shortDate(fromDay(t.dueOn));
}
