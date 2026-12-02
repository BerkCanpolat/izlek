import { usePathname, useRootNavigationState, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, DeviceEventEmitter, NativeModules } from 'react-native';

type BackupPicker = {
  open(): Promise<void>;
  pending(): Promise<string|null>;
  read(id:string): Promise<{uri:string;name:string}|null>;
  clear(id:string): void;
};

export const backupPicker:BackupPicker|undefined=NativeModules.IzlekBackupPicker;

export function BackupPickerListener(){
  const router=useRouter();
  const ready=Boolean(useRootNavigationState()?.key);
  const pathname=usePathname();
  const currentPath=useRef(pathname),seen=useRef<string>(null);
  currentPath.current=pathname;
  useEffect(()=>{
    if(!ready||!backupPicker)return;
    let active=true;
    function open(id:string|null){
      if(!active||!id||seen.current===id)return;
      seen.current=id;
      if(currentPath.current==='/backup')router.setParams({importId:id});
      else router.push({pathname:'/[screen]',params:{screen:'backup',importId:id}});
    }
    const check=()=>void backupPicker.pending().then(open).catch(()=>undefined);
    const selection=DeviceEventEmitter.addListener('izlekBackupSelected',open);
    const foreground=AppState.addEventListener('change',state=>{if(state==='active')check();});
    check();
    return ()=>{active=false;selection.remove();foreground.remove();};
  },[ready,router]);
  return null;
}
