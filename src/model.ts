export type Status = 'todo' | 'doing' | 'done';
export type Priority = 'low' | 'normal' | 'high';

export type BoardLabels = Record<Status,string>;
export const defaultBoardLabels:BoardLabels={todo:'Yapılacak',doing:'Yapılıyor',done:'Bitti'};

export const STATUSES: ReadonlyArray<{ value: Status; label: string }> = [
  { value: 'todo', label: defaultBoardLabels.todo },
  { value: 'doing', label: defaultBoardLabels.doing },
  { value: 'done', label: defaultBoardLabels.done },
];
export const PRIORITIES: ReadonlyArray<{ value: Priority; label: string }> = [
  { value: 'low', label: 'Düşük' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'Yüksek' },
];
export const LABELS = ['Özellik', 'Arayüz', 'API', 'Hata', 'Test'] as const;
export type Label = (typeof LABELS)[number];

export const SWATCHES = [
  { name: 'Gri', value: '#858585' },
  { name: 'Çelik', value: '#9FB5C7' },
  { name: 'Yeşil', value: '#9FCEB4' },
  { name: 'Kum', value: '#C9BFA6' },
  { name: 'Kömür', value: '#555A61' },
];

export type Project = {
  id: string;
  name: string;
  description: string;
  color: string;
  area: string;
  deadline: string | null;
  icon: 'grid' | 'projects' | 'image' | 'note';
  starred: number;
  createdAt: number;
  archivedAt: number | null;
  tech: string[];
};
export type Task = {
  id: string;
  projectId: string;
  title: string;
  note: string;
  blocker: string;
  status: Status;
  priority: Priority;
  labels: Label[];
  dueOn: string | null;
  createdAt: number;
  completedAt: number | null;
  position: number;
  githubAt: number | null;
};
export type Step = { id: string; taskId: string; title: string; done: number; position: number };
export type Media = {
  id: string;
  projectId: string;
  taskId: string | null;
  kind: 'attachment' | 'cover' | 'gallery' | 'logo';
  name: string;
  file: string;
  mime: string;
  size: number;
  addedAt: number;
};
export type Activity = {
  id: string;
  projectId: string;
  taskId: string | null;
  type: 'started' | 'completed' | 'archived';
  at: number;
};
export type Review = { week: string; goal: string; projectId: string | null };
export type Milestone = { id: string; projectId: string; name: string; taskIds: string[] };
export type BoardLane = { x: number; y: number; rotation: number };
export type BoardLayout = Record<Status, BoardLane>;
export type TemplateTask = Pick<Task,'title'|'note'|'priority'|'labels'> & { steps: string[] };
export type ProjectTemplate = {
  id: string;
  name: string;
  description: string;
  color: string;
  area: string;
  tech: string[];
  tasks: TemplateTask[];
};
export const projectPurposes=['Kendimi geliştirmek','Ürünü canlıya almak','Her ikisi'] as const;
export const projectCategories=['Web','Mobil','Oyun','Masaüstü','Sunucu / API','Veri / Yapay zekâ','Diğer'] as const;
export type ProjectDocs={
  purpose:string; category:string; goal:string; audience:string; highlights:string; usage:string;
  requirements:string; installation:string; repository:string; demo:string;
};
export const emptyProjectDocs:ProjectDocs={
  purpose:'',category:'',goal:'',audience:'',highlights:'',usage:'',requirements:'',installation:'',repository:'',demo:'',
};
export type ProjectDecision={id:string;projectId:string;title:string;reason:string;createdAt:number};
export type TaskIssue={id:string;taskId:string;title:string;problem:string;solution:string;createdAt:number};

export type Data = {
  projects: Project[];
  projectDocs: Record<string,ProjectDocs>;
  decisions: ProjectDecision[];
  issues: TaskIssue[];
  tasks: Task[];
  steps: Step[];
  media: Media[];
  activities: Activity[];
  reviews: Review[];
  milestones: Milestone[];
  templates: ProjectTemplate[];
  boardLayouts: Record<string,BoardLayout>;
  boardLabels: Record<string,BoardLabels>;
  nextTasks: Record<string,string>;
  lastBackup: { at: number; bytes: number } | null;
};

export const emptyData: Data = {
  projects: [], projectDocs: {}, decisions: [], issues: [], tasks: [], steps: [], media: [], activities: [], reviews: [], milestones: [], templates: [], boardLayouts: {}, boardLabels: {}, nextTasks: {}, lastBackup: null,
};

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

export function dayId(date: Date | number = new Date()) {
  const d = new Date(date);
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
}

export function fromDay(id: string) { return new Date(id + 'T12:00:00'); }

export function days(date: Date, count: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
}

export function monday(date: Date) {
  return days(date, -(date.getDay() + 6) % 7);
}

export function endOfDay(date: Date) {
  const result = new Date(date);
  result.setHours(23,59,59,999);
  return result;
}

export function fullDate(date: Date | number) {
  return new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric'}).format(date);
}

export function shortDate(date: Date | number) {
  return new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'short'}).format(date).replace('.','');
}

export function dayMonth(date: Date | number) {
  return new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long'}).format(date);
}

export function monthYear(date: Date) {
  return new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(date);
}

export function clockTime(date: Date | number) {
  return new Intl.DateTimeFormat('tr-TR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
}

export function formatBytes(bytes: number) {
  if(bytes<1024) return bytes+' B';
  const n=bytes/(bytes<1048576?1024:1048576);
  return n.toLocaleString('tr-TR',{maximumFractionDigits:1})+(bytes<1048576?' KB':' MB');
}

export type Period = 'day' | 'week' | 'month' | 'year';
export const PERIODS: ReadonlyArray<{ label: string; value: Period }> = [
  {label:'Gün',value:'day'}, {label:'Hafta',value:'week'}, {label:'Ay',value:'month'}, {label:'Yıl',value:'year'},
];

export function periodStart(date: Date, period: Period) {
  if(period==='year') return new Date(date.getFullYear(),0,1);
  if(period==='month') return new Date(date.getFullYear(),date.getMonth(),1);
  const result=period==='week'?monday(date):new Date(date);
  result.setHours(0,0,0,0);
  return result;
}

export function shiftPeriod(date: Date, period: Period, step: number) {
  const start=periodStart(date,period);
  if(period==='year') return new Date(start.getFullYear()+step,0,1);
  if(period==='month') return new Date(start.getFullYear(),start.getMonth()+step,1);
  return days(start,step*(period==='week'?7:1));
}

export function periodRange(date: Date, period: Period) {
  const start=periodStart(date,period);
  const end=days(shiftPeriod(start,period,1),-1);
  return { start, end };
}

export function periodLabel(date: Date, period: Period) {
  const {start,end}=periodRange(date,period);
  return period==='day' ? fullDate(start) : dayMonth(start)+' - '+fullDate(end);
}

export function todayTasks(tasks: Task[], today: string) {
  return tasks.filter(t=>t.dueOn===today || (t.completedAt!==null && dayId(t.completedAt)===today));
}

export function overdueTasks(tasks: Task[], today: string) {
  return tasks.filter(t=>t.status!=='done' && t.dueOn!==null && t.dueOn<today)
    .sort((a,b)=>a.dueOn!.localeCompare(b.dueOn!));
}

export function measure(tasks: Task[], date: Date, period: Period, now = new Date()) {
  const {start,end}=periodRange(date,period);
  const cutoff=Math.min(+endOfDay(end),+now);
  const made=tasks.filter(t=>t.createdAt>=+start && t.createdAt<=cutoff);
  const completed=tasks.filter(t=>t.completedAt!==null && t.completedAt>=+start && t.completedAt<=cutoff);
  const cohort=made.filter(t=>t.completedAt!==null && t.completedAt<=cutoff).length;
  const activeDays=new Set(completed.map(t=>dayId(t.completedAt!))).size;
  const projects=new Set([...made,...completed].map(t=>t.projectId)).size;
  const average=completed.length?completed.reduce((sum,t)=>sum+((t.completedAt!)-t.createdAt),0)/completed.length/86400000:0;
  return { start,end,cutoff,made,completed,cohort,activeDays,projects,average,
    rate:made.length?Math.round(cohort/made.length*100):null };
}
