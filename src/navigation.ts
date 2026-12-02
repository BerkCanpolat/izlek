import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import type { RootTab } from './ui';

export type Page =
  'project' | 'edit-project' | 'new-project' | 'task' | 'new-task' | 'edit-task' |
  'archive-project' | 'finish' | 'gallery-image' | 'history' | 'ratio' | 'review' | 'backup';
export type Nav = {
  open: (page: Page, params?: Record<string,string>) => void;
  replace: (page: Page, params?: Record<string,string>) => void;
  back: () => void;
  goTab: (tab: RootTab) => void;
};

export function useNav(isRoot=false):Nav {
  const router=useRouter();
  return useMemo(()=>({
    open(page, params={}){router.push({pathname:'/[screen]',params:{screen:page,...params}});},
    replace(page, params={}){router.replace({pathname:'/[screen]',params:{screen:page,...params}});},
    back(){if(router.canGoBack())router.back();else router.replace('/');},
    goTab(tab){
      if(isRoot)router.setParams({tab});
      else router.dismissTo({pathname:'/',params:{tab}});
    },
  }),[router,isRoot]);
}
