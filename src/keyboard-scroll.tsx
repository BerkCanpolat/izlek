import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Keyboard, ScrollView, TextInput, View, type ScrollViewProps, type TextInputProps } from 'react-native';

type Input=ComponentRef<typeof TextInput>;
const focusInput=createContext<(input:Input,focused:boolean)=>void>(()=>{});

export function VisibleInput({ref,onFocus,onBlur,...props}:TextInputProps&{ref?:Ref<Input>}){
  const field=useRef<Input|null>(null);
  const register=useContext(focusInput);
  const setRef=useCallback((value:Input|null)=>{
    field.current=value;
    if(typeof ref==='function')ref(value);
    else if(ref)ref.current=value;
  },[ref]);
  return <TextInput {...props} ref={setRef}
    onFocus={event=>{if(field.current)register(field.current,true);onFocus?.(event);}}
    onBlur={event=>{if(field.current)register(field.current,false);onBlur?.(event);}}/>;
}

/** Handles both windows resized by Android and translucent modal windows overlapped by the IME. */
export function useKeyboardOverlap(){
  const viewport=useRef<ComponentRef<typeof View>>(null);
  const keyboardTop=useRef<number|null>(null);
  const [overlap,setOverlap]=useState(0);

  const measure=useCallback(()=>{
    viewport.current?.measureInWindow((_,top,__,height)=>{
      const keyboard=keyboardTop.current;
      setOverlap(keyboard===null?0:Math.max(0,Math.ceil(top+height-keyboard)));
    });
  },[]);
  useEffect(()=>{
    const show=Keyboard.addListener('keyboardDidShow',e=>{keyboardTop.current=e.endCoordinates.screenY;measure();});
    const hide=Keyboard.addListener('keyboardDidHide',()=>{keyboardTop.current=null;setOverlap(0);});
    const existing=Keyboard.metrics();
    if(existing){keyboardTop.current=existing.screenY;measure();}
    return ()=>{show.remove();hide.remove();};
  },[measure]);
  return {viewport,overlap,measure};
}

export function KeyboardScroll({children,avoidOverlap=true,keyboardShouldPersistTaps='handled',...props}:ScrollViewProps&{
  children:ReactNode;avoidOverlap?:boolean;
}){
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const focused=useRef<Input|null>(null);
  const offset=useRef(0);
  const attempt=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const {viewport,overlap,measure}=useKeyboardOverlap();
  const reveal=useCallback(()=>{
    clearTimeout(attempt.current);
    attempt.current=setTimeout(()=>{
      const input=focused.current;
      if(!input?.isFocused())return;
      viewport.current?.measureInWindow((_,y,__,height)=>{
        input.measureInWindow((___,top,____,size)=>{
          if(input!==focused.current||height<=0||size<=0)return;
          const keyboard=Keyboard.metrics();
          const bottom=Math.min(y+height,keyboard?.screenY??Infinity)-15;
          const gap=top+size-bottom;
          if(gap>1)scroll.current?.scrollTo({y:Math.max(0,offset.current+gap),animated:true});
          else if(top<y+8)scroll.current?.scrollTo({y:Math.max(0,offset.current+top-y-8),animated:true});
        });
      });
    },75);
  },[viewport]);
  useEffect(()=>{
    const subscription=Keyboard.addListener('keyboardDidShow',reveal);
    return ()=>{subscription.remove();clearTimeout(attempt.current);};
  },[reveal]);
  const register=useCallback((input:Input,active:boolean)=>{
    if(active){focused.current=input;reveal();}
    else if(focused.current===input){focused.current=null;clearTimeout(attempt.current);}
  },[reveal]);
  return <View ref={viewport} collapsable={false} style={{flex:1}}
    onLayout={()=>{measure();if(focused.current)reveal();}}>
    <focusInput.Provider value={register}>
      <ScrollView {...props} ref={scroll}
        style={[props.style,avoidOverlap&&{marginBottom:overlap}]}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        onScroll={event=>{offset.current=event.nativeEvent.contentOffset.y;props.onScroll?.(event);}}
        scrollEventThrottle={32}>{children}</ScrollView>
    </focusInput.Provider>
  </View>;
}
