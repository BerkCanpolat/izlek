import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Alert, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { readData, subscribe } from './db';
import type { Data } from './model';
import { Action, C, Frame, T } from './ui';

const AppData=createContext<Data|null>(null);
export function useData() {
  const data=useContext(AppData);
  if(!data) throw new Error('İzlek data provider is missing.');
  return data;
}

export function DataProvider({children}:{children:ReactNode}) {
  const [data,setData]=useState<Data|null>(null);
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let disposed=false,serial=0;
    const read=()=>{
      const n=++serial;
      readData().then(value=>{if(!disposed&&n===serial){setData(value);setError('');}})
        .catch(e=>{if(!disposed&&n===serial)setError(String(e?.message??e));});
    };
    read();
    const stop=subscribe(read);
    return ()=>{disposed=true;stop();};
  },[attempt]);
  useEffect(()=>{
    if(data||error)void SplashScreen.hideAsync().catch(()=>undefined);
  },[data,error]);
  if(!data) return error?<Frame>
    <T y={124} w={350} size={32} weight="semi">İzlek açılamadı</T>
    <T y={166} w={350} size={14} lines={5} col={C.soft}>{error}</T>
    <Action y={300} title="Yeniden dene" onPress={()=>setAttempt(n=>n+1)}/>
  </Frame>:<View style={{flex:1,backgroundColor:C.bg}}/>;
  return <AppData.Provider value={data}>{children}</AppData.Provider>;
}

export async function act<T>(fn:()=>Promise<T>,onSuccess?:(value:T)=>void) {
  try { const value=await fn(); onSuccess?.(value); return value; }
  catch(error) { Alert.alert('İzlek',error instanceof Error?error.message:String(error)); }
  return undefined;
}
