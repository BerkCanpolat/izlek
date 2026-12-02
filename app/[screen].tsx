import { useLocalSearchParams } from 'expo-router';
import type { Period, Status } from '../src/model';
import { useNav } from '../src/navigation';
import { useData } from '../src/state';
import { Action, Frame, Heading, Top } from '../src/ui';

export default function Screen() {
  const {screen,id,projectId,status,index,date,period,importId}=useLocalSearchParams<{
    screen:string;id?:string;projectId?:string;status?:Status;index?:string;date?:string;period?:Period;importId?:string;
  }>();
  const nav=useNav(),data=useData();
  const project=data.projects.find(p=>p.id===id);
  const task=data.tasks.find(t=>t.id===id);
  if(screen==='new-project'||(screen==='edit-project'&&project)){
    const { ProjectForm }=require('../src/projects') as typeof import('../src/projects');
    return <ProjectForm key={project?.id} project={project} nav={nav}/>;
  }
  if(screen==='project'&&project){
    const { ProjectPage }=require('../src/projects') as typeof import('../src/projects');
    return <ProjectPage key={project.id} project={project} nav={nav} analytics={tasks=>{
      const { AnalyticsPanel }=require('../src/activity') as typeof import('../src/activity');
      return <AnalyticsPanel tasks={tasks} nav={nav} projectId={project.id}/>;
    }}/>;
  }
  if(screen==='new-task'||(screen==='edit-task'&&task)){
    const { TaskForm }=require('../src/tasks') as typeof import('../src/tasks');
    return <TaskForm key={task?.id} task={task} projectId={projectId} initial={status} nav={nav}/>;
  }
  if(screen==='task'&&task){
    const { TaskPage }=require('../src/tasks') as typeof import('../src/tasks');
    return <TaskPage key={task.id} task={task} nav={nav}/>;
  }
  if(project&&(screen==='archive-project'||screen==='finish'||screen==='gallery-image')){
    const { ArchiveProject, FinishProject, GalleryImage }=require('../src/archive') as typeof import('../src/archive');
    if(screen==='archive-project')return <ArchiveProject key={project.id} project={project} nav={nav}/>;
    if(screen==='finish')return <FinishProject project={project} nav={nav}/>;
    return <GalleryImage projectId={project.id} start={Number(index)||0} nav={nav}/>;
  }
  if(screen==='history'||screen==='ratio'||screen==='review'){
    const { History, Ratio, WeeklyReview }=require('../src/activity') as typeof import('../src/activity');
    if(screen==='history')return <History projectId={projectId} nav={nav}/>;
    if(screen==='review')return <WeeklyReview nav={nav}/>;
    return <Ratio projectId={projectId||undefined} initialPeriod={period} initialDate={date} nav={nav}/>;
  }
  if(screen==='backup'){
    const { Backup }=require('../src/backup') as typeof import('../src/backup');
    return <Backup nav={nav} importId={importId}/>;
  }
  return <Frame>
    <Top back={nav.back}/>
    <Heading title="Kayıt bulunamadı" size={34}/>
    <Action title="Geri" y={182} style="secondary" onPress={nav.back}/>
  </Frame>;
}
