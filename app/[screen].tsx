import { useLocalSearchParams } from 'expo-router';
import type { Period, Status } from '../src/model';
import { useNav } from '../src/navigation';
import { useData } from '../src/state';
import { Action, Frame, Heading, Top } from '../src/ui';

export default function Screen() {
  const {screen,id,projectId,status,index,date,period,importId,templateId,milestoneId,edit,tab,title}=useLocalSearchParams<{
    screen:string;id?:string;projectId?:string;status?:Status;index?:string;date?:string;period?:Period;importId?:string;templateId?:string;milestoneId?:string;edit?:string;tab?:string;title?:string;
  }>();
  const nav=useNav(),data=useData();
  const project=data.projects.find(p=>p.id===id);
  const task=data.tasks.find(t=>t.id===id);
  if(screen==='new-project'||(screen==='edit-project'&&project)){
    const { ProjectForm }=require('../src/projects') as typeof import('../src/projects');
    const template=data.templates.find(t=>t.id===templateId);
    return <ProjectForm key={project?.id??template?.id} project={project} template={template} nav={nav}/>;
  }
  if(screen==='templates'){
    const { Templates }=require('../src/project-planning') as typeof import('../src/project-planning');
    return <Templates nav={nav}/>;
  }
  if(project&&(screen==='next-task'||screen==='blocked-tasks'||screen==='milestones'||screen==='milestone')){
    const { NextTaskPicker, Milestones, MilestoneDetail, MilestoneEditor }=require('../src/project-planning') as typeof import('../src/project-planning');
    if(screen==='next-task'&&project.archivedAt===null)return <NextTaskPicker project={project} nav={nav}/>;
    if(screen==='blocked-tasks')return <NextTaskPicker project={project} nav={nav} blocked/>;
    if(screen==='milestones')return <Milestones project={project} nav={nav}/>;
    const milestone=data.milestones.find(m=>m.id===milestoneId&&m.projectId===project.id);
    if(screen==='milestone'&&milestone&&(edit!=='1'||project.archivedAt!==null))
      return <MilestoneDetail project={project} milestone={milestone} nav={nav}/>;
    if(screen==='milestone'&&project.archivedAt===null&&(milestone||!milestoneId)){
      return <MilestoneEditor key={milestoneId??project.id} project={project} milestone={milestone} nav={nav}/>;
    }
  }
  if(screen==='project'&&project){
    const { ProjectPage }=require('../src/projects') as typeof import('../src/projects');
    return <ProjectPage key={project.id} initialTab={tab==='1'?1:0} project={project} nav={nav} analytics={tasks=>{
      const { AnalyticsPanel }=require('../src/activity') as typeof import('../src/activity');
      return <AnalyticsPanel tasks={tasks} nav={nav} projectId={project.id}/>;
    }}/>;
  }
  if(screen==='new-task'||(screen==='edit-task'&&task)){
    const { TaskForm }=require('../src/tasks') as typeof import('../src/tasks');
    return <TaskForm key={task?.id} initialTitle={title} task={task} projectId={projectId} initial={status} nav={nav}/>;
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
  if(project&&screen==='project-docs'){
    const { ProjectDocsPage }=require('../src/project-documentation') as typeof import('../src/project-documentation');
    return <ProjectDocsPage key={project.id} project={project} nav={nav}/>;
  }
  if(project&&screen==='readme'){
    const { Readme }=require('../src/readme') as typeof import('../src/readme');
    const milestone=milestoneId?data.milestones.find(m=>m.id===milestoneId&&m.projectId===project.id):undefined;
    return <Readme project={project} milestone={milestone} nav={nav}/>;
  }
  if((project&&screen==='decisions')||(task&&screen==='task-issues')){
    const { Journal }=require('../src/journals') as typeof import('../src/journals');
    return <Journal key={project?.id??task?.id} project={project} task={screen==='task-issues'?task:undefined} nav={nav}/>;
  }
  if(screen==='experience'){
    const { Experience }=require('../src/experience') as typeof import('../src/experience');
    return <Experience nav={nav}/>;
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
