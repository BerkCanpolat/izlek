import * as SQLite from 'expo-sqlite';
import type { Activity, BoardLabels, BoardLayout, Data, Label, Media, Milestone, Priority, Project, ProjectDecision, ProjectDocs, ProjectTemplate, Review, Status, Step, Task, TaskIssue } from './model';
import { widenLegacyLayout } from './board-geometry';
import { dayId, days, defaultBoardLabels, emptyProjectDocs, monday, newId } from './model';

type Db = SQLite.SQLiteDatabase;
const schema = `
CREATE TABLE IF NOT EXISTS projects(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, color TEXT NOT NULL,
  area TEXT NOT NULL, deadline TEXT, icon TEXT NOT NULL, starred INTEGER NOT NULL DEFAULT 0,
  createdAt INTEGER NOT NULL, archivedAt INTEGER, tech TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS tasks(
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL, note TEXT NOT NULL, status TEXT NOT NULL, priority TEXT NOT NULL,
  labels TEXT NOT NULL, dueOn TEXT, createdAt INTEGER NOT NULL, completedAt INTEGER, position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS steps(
  id TEXT PRIMARY KEY, taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL, done INTEGER NOT NULL, position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS media(
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  taskId TEXT REFERENCES tasks(id) ON DELETE CASCADE, kind TEXT NOT NULL,
  name TEXT NOT NULL, file TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, addedAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS activities(
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  taskId TEXT REFERENCES tasks(id) ON DELETE CASCADE, type TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews(
  week TEXT PRIMARY KEY, goal TEXT NOT NULL, projectId TEXT REFERENCES projects(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tasks_project_status ON tasks(projectId,status,position);
CREATE INDEX IF NOT EXISTS tasks_due ON tasks(dueOn);
CREATE INDEX IF NOT EXISTS tasks_dates ON tasks(completedAt,createdAt);
CREATE INDEX IF NOT EXISTS activity_date ON activities(at DESC);
CREATE INDEX IF NOT EXISTS steps_task ON steps(taskId,position);
CREATE INDEX IF NOT EXISTS media_owner ON media(projectId,taskId,kind);
`;
export const databaseVersion=4;

async function migrate(db:Db) {
  const version=(await db.getFirstAsync<{user_version:number}>('PRAGMA user_version'))?.user_version??0;
  if(version===databaseVersion)return;
  if(version>databaseVersion)throw new Error('İzlek veritabanı daha yeni bir sürüm gerektiriyor.');
  await db.withTransactionAsync(async()=>{
    if(version===0)await db.execAsync(schema);
    if(version<2)await db.execAsync(`
      ALTER TABLE tasks ADD COLUMN blocker TEXT NOT NULL DEFAULT '';
      CREATE TABLE milestones(
        id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL, createdAt INTEGER NOT NULL
      );
      CREATE INDEX milestones_project ON milestones(projectId,createdAt);
      CREATE TABLE milestone_tasks(
        milestoneId TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
        taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        PRIMARY KEY(milestoneId,taskId)
      );
      CREATE INDEX milestone_tasks_task ON milestone_tasks(taskId);
      CREATE TABLE next_tasks(
        projectId TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
        taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE
      );
      CREATE TABLE board_layouts(
        projectId TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, layout TEXT NOT NULL
      );
      CREATE TABLE project_templates(
        id TEXT PRIMARY KEY, name TEXT NOT NULL, content TEXT NOT NULL, createdAt INTEGER NOT NULL
      );
      `);
    if(version<3)await db.execAsync(`
      CREATE TABLE board_labels(
        projectId TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
        todo TEXT NOT NULL, doing TEXT NOT NULL, done TEXT NOT NULL
      );`);
    if(version===2){
      const boards=await db.getAllAsync<{projectId:string;layout:string}>('SELECT projectId,layout FROM board_layouts');
      for(const board of boards){
        const previous=JSON.parse(board.layout) as BoardLayout;
        const next=widenLegacyLayout(previous);
        await db.runAsync('UPDATE board_layouts SET layout=? WHERE projectId=?',JSON.stringify(next),board.projectId);
      }
    }
    await db.execAsync(`
      ALTER TABLE tasks ADD COLUMN githubAt INTEGER;
      CREATE TABLE project_docs(
        projectId TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, content TEXT NOT NULL
      );
      CREATE TABLE project_decisions(
        id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL, reason TEXT NOT NULL, createdAt INTEGER NOT NULL
      );
      CREATE INDEX decisions_project ON project_decisions(projectId,createdAt);
      CREATE TABLE task_issues(
        id TEXT PRIMARY KEY, taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        title TEXT NOT NULL, problem TEXT NOT NULL, solution TEXT NOT NULL, createdAt INTEGER NOT NULL
      );
      CREATE INDEX issues_task ON task_issues(taskId,createdAt);
      PRAGMA user_version = ${databaseVersion};`);
  });
}

let dbPromise: Promise<Db> | undefined;
let pending: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function openDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('izlek.db');
      await db.execAsync('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
      await migrate(db);
      if (__DEV__) await prepareDemo(db);
      return db;
    })().catch(error=>{ dbPromise=undefined; throw error; });
  }
  return dbPromise;
}

export function write<T>(job: (db: Db) => Promise<T>): Promise<T> {
  const operation = pending.then(async () => {
    const db=await openDb();
    let result!: T;
    await db.withTransactionAsync(async () => { result=await job(db); });
    for (const listener of listeners) listener();
    return result;
  });
  pending=operation.catch(()=>undefined);
  return operation;
}

export async function readData(): Promise<Data> {
  await pending;
  const db=await openDb();
  const [projects,tasks,steps,media,activities,reviews,meta,milestones,links,templates,boards,boardLabels,next,docs,decisions,issues]=await Promise.all([
    db.getAllAsync<Omit<Project,'tech'>&{tech:string}>('SELECT * FROM projects ORDER BY starred DESC, createdAt DESC'),
    db.getAllAsync<Omit<Task,'labels'>&{labels:string}>('SELECT * FROM tasks ORDER BY position,createdAt'),
    db.getAllAsync<Step>('SELECT * FROM steps ORDER BY position'),
    db.getAllAsync<Media>('SELECT * FROM media ORDER BY addedAt'),
    db.getAllAsync<Activity>('SELECT * FROM activities ORDER BY at DESC'),
    db.getAllAsync<Review>('SELECT * FROM reviews ORDER BY week DESC'),
    db.getFirstAsync<{value:string}>("SELECT value FROM meta WHERE key='lastBackup'"),
    db.getAllAsync<Omit<Milestone,'taskIds'>>('SELECT id,projectId,name FROM milestones ORDER BY createdAt'),
    db.getAllAsync<{milestoneId:string;taskId:string}>('SELECT milestoneId,taskId FROM milestone_tasks'),
    db.getAllAsync<{id:string;name:string;content:string}>('SELECT id,name,content FROM project_templates ORDER BY createdAt DESC'),
    db.getAllAsync<{projectId:string;layout:string}>('SELECT projectId,layout FROM board_layouts'),
    db.getAllAsync<BoardLabels&{projectId:string}>('SELECT projectId,todo,doing,done FROM board_labels'),
    db.getAllAsync<{projectId:string;taskId:string}>('SELECT projectId,taskId FROM next_tasks'),
    db.getAllAsync<{projectId:string;content:string}>('SELECT projectId,content FROM project_docs'),
    db.getAllAsync<ProjectDecision>('SELECT * FROM project_decisions ORDER BY createdAt DESC'),
    db.getAllAsync<TaskIssue>('SELECT * FROM task_issues ORDER BY createdAt DESC'),
  ]);
  const taskIds=new Map<string,string[]>();
  for(const {milestoneId,taskId} of links){
    const ids=taskIds.get(milestoneId);
    if(ids)ids.push(taskId);
    else taskIds.set(milestoneId,[taskId]);
  }
  return {
    projectDocs:Object.fromEntries(docs.map(row=>[row.projectId,{...emptyProjectDocs,...JSON.parse(row.content)} as ProjectDocs])),
    decisions,issues,
    milestones:milestones.map(m=>({...m,taskIds:taskIds.get(m.id)??[]})),
    templates:templates.map(({id,name,content})=>({...JSON.parse(content),id,name}) as ProjectTemplate),
    boardLayouts:Object.fromEntries(boards.map(b=>[b.projectId,JSON.parse(b.layout) as BoardLayout])),
    boardLabels:Object.fromEntries(boardLabels.map(({projectId,...labels})=>[projectId,labels])),
    nextTasks:Object.fromEntries(next.map(n=>[n.projectId,n.taskId])),
    projects:projects.map(p=>({...p,tech:JSON.parse(p.tech) as string[]})),
    tasks:tasks.map(t=>({...t,labels:JSON.parse(t.labels) as Label[]})),
    steps,media,activities,reviews,lastBackup:meta?JSON.parse(meta.value):null,
  };
}

export type ProjectInput = { name:string; description:string; area:string; deadline:string|null; color:string; tech:string[]; docs?:ProjectDocs };
export type TaskInput = { title:string; note:string; projectId:string; status:Status; priority:Priority; labels:Label[]; dueOn:string|null; blocker:string };

export function saveProject(input: ProjectInput, id?: string, template?:ProjectTemplate) {
  return write(async db=>{
    if(id) {
      await db.runAsync('UPDATE projects SET name=?,description=?,area=?,deadline=?,color=?,tech=? WHERE id=?',
        input.name.trim(),input.description.trim(),input.area.trim(),input.deadline,input.color,JSON.stringify(input.tech),id);
      if(input.docs)await saveDocs(db,id,input.docs);
      return id;
    }
    const key=newId();
    await db.runAsync('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      key,input.name.trim(),input.description.trim(),input.color,input.area.trim(),input.deadline,
      'projects',0,Date.now(),null,JSON.stringify(input.tech));
    if(input.docs)await saveDocs(db,key,input.docs);
    if(template){
      for(const [index,task] of template.tasks.entries()){
        const taskId=newId();
        await db.runAsync(`INSERT INTO tasks(id,projectId,title,note,status,priority,labels,dueOn,createdAt,completedAt,position)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)`,taskId,key,task.title,task.note,'todo',task.priority,JSON.stringify(task.labels),
          null,Date.now(),null,index*1024);
        for(const [position,title] of task.steps.entries()){
          await db.runAsync('INSERT INTO steps VALUES(?,?,?,?,?)',newId(),taskId,title,0,position);
        }
      }
    }
    return key;
  });
}

async function saveDocs(db:Db,projectId:string,docs:ProjectDocs){
  const content=Object.fromEntries(Object.entries(docs).map(([key,text])=>[key,text.trim()]));
  await db.runAsync('INSERT OR REPLACE INTO project_docs VALUES(?,?)',projectId,JSON.stringify(content));
}

export function saveProjectDocs(projectId:string,docs:ProjectDocs){
  return write(db=>saveDocs(db,projectId,docs));
}

export function saveDecision(projectId:string,title:string,reason:string,id?:string){
  return write(async db=>{
    if(!title.trim()||!reason.trim())throw new Error('Kararı ve gerekçesini yaz.');
    if(id)await db.runAsync('UPDATE project_decisions SET title=?,reason=? WHERE id=? AND projectId=?',
      title.trim(),reason.trim(),id,projectId);
    else await db.runAsync('INSERT INTO project_decisions VALUES(?,?,?,?,?)',newId(),projectId,title.trim(),reason.trim(),Date.now());
  });
}

export function removeDecision(id:string,projectId:string){
  return write(db=>db.runAsync('DELETE FROM project_decisions WHERE id=? AND projectId=?',id,projectId));
}

export function saveIssue(taskId:string,title:string,problem:string,solution:string,id?:string){
  return write(async db=>{
    if(!title.trim()||!problem.trim())throw new Error('Hata başlığını ve karşılaştığın sorunu yaz.');
    if(id)await db.runAsync('UPDATE task_issues SET title=?,problem=?,solution=? WHERE id=? AND taskId=?',
      title.trim(),problem.trim(),solution.trim(),id,taskId);
    else await db.runAsync('INSERT INTO task_issues VALUES(?,?,?,?,?,?)',
      newId(),taskId,title.trim(),problem.trim(),solution.trim(),Date.now());
  });
}

export function removeIssue(id:string,taskId:string){
  return write(db=>db.runAsync('DELETE FROM task_issues WHERE id=? AND taskId=?',id,taskId));
}

export function setTaskPublished(id:string,published:boolean){
  return write(db=>db.runAsync('UPDATE tasks SET githubAt=? WHERE id=?',published?Date.now():null,id));
}

export function removeProject(id:string){
  return write(async db=>{
    const files=await db.getAllAsync<{file:string}>('SELECT file FROM media WHERE projectId=?',id);
    await db.runAsync('DELETE FROM projects WHERE id=?',id);
    return files.map(f=>f.file);
  });
}

export function saveNextTask(projectId:string,taskId:string|null){
  return write(async db=>{
    if(taskId===null){
      await db.runAsync('DELETE FROM next_tasks WHERE projectId=?',projectId);
      return;
    }
    const task=await db.getFirstAsync("SELECT id FROM tasks WHERE id=? AND projectId=? AND status<>'done'",taskId,projectId);
    if(!task)throw new Error('Sıradaki görev bu projedeki açık bir görev olmalı.');
    await db.runAsync('INSERT OR REPLACE INTO next_tasks VALUES(?,?)',projectId,taskId);
  });
}

export function saveMilestone(projectId:string,name:string,taskIds:string[],id?:string){
  return write(async db=>{
    if(!name.trim())throw new Error('Sürüm hedefini adlandır.');
    const key=id??newId();
    if(id){
      const result=await db.runAsync('UPDATE milestones SET name=? WHERE id=? AND projectId=?',name.trim(),id,projectId);
      if(!result.changes)throw new Error('Sürüm hedefi bulunamadı.');
      await db.runAsync('DELETE FROM milestone_tasks WHERE milestoneId=?',id);
    }else await db.runAsync('INSERT INTO milestones VALUES(?,?,?,?)',key,projectId,name.trim(),Date.now());
    for(const taskId of new Set(taskIds)){
      await db.runAsync('INSERT INTO milestone_tasks SELECT ?,id FROM tasks WHERE id=? AND projectId=?',key,taskId,projectId);
    }
    return key;
  });
}

export function removeMilestone(id:string,projectId:string){
  return write(db=>db.runAsync('DELETE FROM milestones WHERE id=? AND projectId=?',id,projectId));
}

export function saveBoardLayout(projectId:string,layout:BoardLayout){
  return write(db=>db.runAsync('INSERT OR REPLACE INTO board_layouts VALUES(?,?)',projectId,JSON.stringify(layout)));
}

export function saveBoardLabels(projectId:string,labels:BoardLabels){
  return write(db=>db.runAsync('INSERT OR REPLACE INTO board_labels VALUES(?,?,?,?)',projectId,
    labels.todo.trim()||defaultBoardLabels.todo,
    labels.doing.trim()||defaultBoardLabels.doing,
    labels.done.trim()||defaultBoardLabels.done));
}

export function saveTemplate(projectId:string,name:string){
  return write(async db=>{
    const project=await db.getFirstAsync<Pick<Project,'description'|'color'|'area'>&{tech:string}>(
      'SELECT description,color,area,tech FROM projects WHERE id=?',projectId);
    if(!project||!name.trim())throw new Error('Şablon için geçerli bir proje ve ad gerekli.');
    const tasks=await db.getAllAsync<Pick<Task,'id'|'title'|'note'|'priority'>&{labels:string}>(
      'SELECT id,title,note,priority,labels FROM tasks WHERE projectId=? ORDER BY position,createdAt',projectId);
    const steps=await db.getAllAsync<Pick<Step,'taskId'|'title'>>(
      'SELECT s.taskId,s.title FROM steps s JOIN tasks t ON t.id=s.taskId WHERE t.projectId=? ORDER BY s.position',projectId);
    const titles=new Map<string,string[]>();
    for(const step of steps){
      const items=titles.get(step.taskId);
      if(items)items.push(step.title);
      else titles.set(step.taskId,[step.title]);
    }
    const key=newId();
    const content={
      ...project,tech:JSON.parse(project.tech),
      tasks:tasks.map(({id,title,note,priority,labels})=>({title,note,priority,labels:JSON.parse(labels),steps:titles.get(id)??[]})),
    };
    await db.runAsync('INSERT INTO project_templates VALUES(?,?,?,?)',key,name.trim(),JSON.stringify(content),Date.now());
    return key;
  });
}

export function removeTemplate(id:string){
  return write(db=>db.runAsync('DELETE FROM project_templates WHERE id=?',id));
}

export function starProject(project: Project) {
  return write(db=>db.runAsync('UPDATE projects SET starred=1-starred WHERE id=?',project.id));
}

async function event(db: Db,projectId: string,taskId: string|null,type: Activity['type'],at=Date.now()) {
  await db.runAsync('INSERT INTO activities VALUES(?,?,?,?,?)',newId(),projectId,taskId,type,at);
}

async function updateStatus(db: Db, id: string, status: Status) {
  const task=await db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id=?',id);
  if(!task || task.status===status)return false;
  const now=Date.now();
  await db.runAsync('UPDATE tasks SET status=?,completedAt=? WHERE id=?',status,status==='done'?now:null,id);
  if(status==='doing') await event(db,task.projectId,id,'started',now);
  if(status==='done') await event(db,task.projectId,id,'completed',now);
  return true;
}

export function setStatus(id:string,status:Status) { return write(db=>updateStatus(db,id,status)); }

export function undoStatus(before: Task) {
  return write(async db=>{
    if(before.status!=='done'){
      await db.runAsync("DELETE FROM activities WHERE id=(SELECT id FROM activities WHERE taskId=? AND type='completed' ORDER BY at DESC LIMIT 1)",before.id);
    }
    await db.runAsync('UPDATE tasks SET status=?,completedAt=? WHERE id=?',before.status,before.completedAt,before.id);
  });
}

export function saveTask(input: TaskInput, id?: string) {
  return write(async db=>{
    if(id) {
      await db.runAsync('UPDATE tasks SET title=?,note=?,priority=?,labels=?,dueOn=?,blocker=? WHERE id=?',
        input.title.trim(),input.note.trim(),input.priority,JSON.stringify(input.labels),input.dueOn,input.blocker.trim(),id);
      await updateStatus(db,id,input.status);
      return id;
    }
    const key=newId(), now=Date.now();
    await db.runAsync('INSERT INTO tasks(id,projectId,title,note,status,priority,labels,dueOn,createdAt,completedAt,position,blocker) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      key,input.projectId,input.title.trim(),input.note.trim(),input.status,input.priority,
      JSON.stringify(input.labels),input.dueOn,now,input.status==='done'?now:null,now,input.blocker.trim());
    if(input.status!=='todo') await event(db,input.projectId,key,input.status==='doing'?'started':'completed',now);
    return key;
  });
}

export function moveTask(taskId:string,status:Status,beforeId?:string) {
  return write(async db=>{
    const current=await db.getFirstAsync<{projectId:string}>('SELECT projectId FROM tasks WHERE id=?',taskId);
    if(!current)return false;
    const changed=await updateStatus(db,taskId,status);
    if(status==='done')return changed;
    const cards=await db.getAllAsync<{id:string;position:number}>(
      'SELECT id,position FROM tasks WHERE projectId=? AND status=? AND id<>? ORDER BY position,createdAt',
      current.projectId,status,taskId);
    const anchor=cards.findIndex(c=>c.id===beforeId);
    const index=anchor<0?cards.length:anchor;
    const prev=cards[index-1]?.position;
    const next=cards[index]?.position;
    const position=prev===undefined?(next??1024)-1024:next===undefined?prev+1024:prev+(next-prev)/2;
    if((prev===undefined||position>prev)&&(next===undefined||position<next)){
      await db.runAsync('UPDATE tasks SET position=? WHERE id=?',position,taskId);
      return changed;
    }
    cards.splice(index,0,{id:taskId,position:0});
    for(let i=0;i<cards.length;i++) await db.runAsync('UPDATE tasks SET position=? WHERE id=?',i*1024,cards[i]!.id);
    return changed;
  });
}

export function setDue(id:string,dueOn:string|null) { return write(db=>db.runAsync('UPDATE tasks SET dueOn=? WHERE id=?',dueOn,id)); }
export function addStep(taskId:string,title:string) {
  return write(db=>db.runAsync('INSERT INTO steps VALUES(?,?,?,?,?)',newId(),taskId,title.trim(),0,Date.now()));
}
export function toggleStep(id:string) { return write(db=>db.runAsync('UPDATE steps SET done=1-done WHERE id=?',id)); }
export function removeTask(id:string) { return write(db=>db.runAsync('DELETE FROM tasks WHERE id=?',id)); }

export function addMedia(m: Media) {
  return write(async db=>{
    if(m.kind==='cover'||m.kind==='logo') await db.runAsync('DELETE FROM media WHERE projectId=? AND kind=?',m.projectId,m.kind);
    await db.runAsync('INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?)',
      m.id,m.projectId,m.taskId,m.kind,m.name,m.file,m.mime,m.size,m.addedAt);
  });
}
export function removeMedia(id:string) { return write(db=>db.runAsync('DELETE FROM media WHERE id=?',id)); }

export function archiveProject(id:string) {
  return write(async db=>{
    const open=await db.getFirstAsync<{n:number}>("SELECT COUNT(*) AS n FROM tasks WHERE projectId=? AND status<>'done'",id);
    if(open?.n) throw new Error('Projeyi arşivlemeden önce açık görevlerini bitir.');
    const now=Date.now();
    const result=await db.runAsync('UPDATE projects SET archivedAt=? WHERE id=? AND archivedAt IS NULL',now,id);
    if(result.changes) await event(db,id,null,'archived',now);
  });
}

export function saveReview(week:string,goal:string,projectId:string|null) {
  return write(db=>db.runAsync('INSERT OR REPLACE INTO reviews VALUES(?,?,?)',week,goal.trim(),projectId));
}

export function saveBackupInfo(at:number,bytes:number) {
  return write(db=>db.runAsync("INSERT OR REPLACE INTO meta VALUES('lastBackup',?)",JSON.stringify({at,bytes})));
}

async function prepareDemo(db: Db) {
  const initialized=await db.getFirstAsync("SELECT key FROM meta WHERE key='demo-prepared'");
  if(initialized) return;
  const now=new Date(),base=new Date(now.getFullYear(),now.getMonth(),now.getDate(),9,18);
  const time=(offset:number)=>+days(base,offset);
  const id=(offset:number)=>dayId(days(base,offset));
  const anchor=monday(base);
  const deadline=dayId(new Date(base.getFullYear(),base.getMonth()+1,0,12));
  await db.withTransactionAsync(async()=>{
    const examples:Array<[string,string,string,string,Project['icon'],number|null,string[]]>= [
      ['movie','Movie app','TMDB tabanlı film keşif uygulaması.','#F4F4F4','grid',null,['react','typescript','tailwindcss','shadcnui','reactquery']],
      ['site','Kişisel Site','','#9FB5C7','projects',null,['astro','tailwindcss','typescript','vercel']],
      ['photo','Fotoğraf Arşivi','','#C1C4C7','image',null,['kotlin','jetpackcompose','sqlite']],
      ['notes','Cep Notları','','#9FCEB4','note',time(-5),['kotlin','jetpackcompose','sqlite']],
      ['film','Film Defteri','','#9FCEB4','grid',time(-13),['vuedotjs','vite','supabase']],
    ];
    for(let i=0;i<12;i++){
      const names=['Kitap Notları','Bütçe Paneli','Renk Defteri','Koleksiyon','Günlük','Çizim Alanı',
        'İlham Panosu','Okuma Listesi','Mini Rehber','Yer İmleri','Ses Arşivi','Tarif Defteri'];
      examples.push(['past'+i,names[i]!,'','#9FCEB4','note',time(-24-i*26),['typescript','sqlite']]);
    }
    for(let i=0;i<examples.length;i++){
      const [key,name,desc,color,icon,archive,tech]=examples[i]!;
      const created=archive===null?time(-12-i):archive-11*86400000;
      await db.runAsync('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        key,name,desc,color,key==='movie'?'Frontend':'',key==='movie'?deadline:null,icon,
        key==='movie'?1:0,created,archive,JSON.stringify(tech));
    }
    const insertTask=async(key:string,projectId:string,title:string,status:Status,offset:number|null,position:number,label:Label,note='')=>{
      const complete=status==='done'?time(offset??0)-(position%3)*900000:null;
      const created=complete!==null?complete-2*86400000:time(-3);
      await db.runAsync('INSERT INTO tasks(id,projectId,title,note,status,priority,labels,dueOn,createdAt,completedAt,position) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        key,projectId,title,note,status,key==='discover'?'high':'normal',JSON.stringify([label]),
        offset===null?null:id(offset),created,complete,position);
      if(complete) await event(db,projectId,key,'completed',complete);
    };
    await insertTask('discover','movie','Keşfet ekranı','doing',0,0,'Arayüz','Önce küçük ekran ölçülerinde kontrol et.');
    await insertTask('palette','site','Renk paletini seç','todo',0,1,'Arayüz');
    await insertTask('film-cards','movie','Film kartlarını çiz','done',0,3,'Arayüz','Film kartlarının liste ve boş durum örnekleri.');
    await insertTask('site-layout','site','Liste görünümünü düzenle','done',0,4,'Arayüz');
    await insertTask('site-preview','site','Önizleme bağlantısı hazırla','done',0,5,'Test');
    await insertTask('search','movie','Arama filtreleri','doing',1,7,'API');
    const rest:Array<[string,string,string,Status,number|null,Label]>= [
      ['trailer','movie','Fragman görünümü','todo',2,'Arayüz'],['favorites','movie','Favori listesi','todo',3,'Özellik'],
      ['notify','movie','Bildirim ayarları','todo',null,'Özellik'],['states','movie','Boş durumlar','todo',null,'Arayüz'],
      ['theme','movie','Tema geçişini kur','done',-1,'Özellik'],['first','movie','İlk ekranı tasarla','done',-1,'Özellik'],
      ['structure','movie','Proje yapısını kur','done',-2,'Özellik'],['site-nav','site','Gezinmeyi düzenle','done',-1,'Arayüz'],
      ['site-test','site','Mobil görünümü test et','doing',2,'Test'],['site-copy','site','Proje metinlerini yaz','todo',4,'Özellik'],
      ['site-a11y','site','Erişilebilirliği kontrol et','todo',5,'Test'],
      ['photo-albums','photo','Albüm görünümünü tasarla','todo',null,'Arayüz'],
      ['photo-picker','photo','Fotoğraf seçiciyi ekle','todo',null,'Özellik'],
      ['photo-sort','photo','Albüm sıralamasını belirle','todo',null,'Özellik'],
      ['photo-test','photo','Arşiv akışını test et','todo',null,'Test'],
    ];
    for(let n=0;n<rest.length;n++){
      const [key,p,title,s,offset,label]=rest[n]!;
      await insertTask(key,p,title,s,offset,n+10,label);
    }
    const archived=['Boş ekranı düzenle','Not aramayı bitir','Yeni not akışını kur','Not detayını tasarla',
      'Koyu tema ekle','Liste görünümünü yap','Veri modelini oluştur','İlk taslağı çiz'];
    for(let i=0;i<archived.length;i++) await insertTask('note-'+i,'notes',archived[i]!,'done',[-5,-5,-7,-8,-9,-12,-15,-16][i]!,i,'Özellik');
    for(let i=0;i<6;i++) await insertTask('film-'+i,'film',['Film listesini kur','Favorileri sakla','Notları düzenle','Listeyi test et','Kapakları düzenle','İlk taslağı çiz'][i]!,'done',-13-i,i,'Özellik');
    for(let i=0;i<12;i++){
      for(let j=0;j<12;j++) await insertTask('past-'+i+'-'+j,'past'+i,
        ['İlk taslağı çiz','Akışı doğrula','Görevleri grupla','Yeni görünümü hazırla','Ayarları ekle','Listeyi test et'][j%6]!,
        'done',-24-i*26-j,j,'Özellik');
      await event(db,'past'+i,null,'archived',time(-24-i*26));
    }
    const steps=['Ekran taslağı','Film kartları','Boş durum','Son kontrol'];
    for(let i=0;i<steps.length;i++) await db.runAsync('INSERT INTO steps VALUES(?,?,?,?,?)','disc-step-'+i,'discover',steps[i]!,+(i<2),i);
    const filmSteps=['Kart düzenini çiz','Poster oranlarını kontrol et','Boş durumu ekle'];
    for(let i=0;i<filmSteps.length;i++) await db.runAsync('INSERT INTO steps VALUES(?,?,?,?,?)','film-step-'+i,'film-cards',filmSteps[i]!,1,i);
    await event(db,'movie','discover','started',+base-33*60000);
    await event(db,'notes',null,'archived',time(-5));
    await event(db,'film',null,'archived',time(-13));
    await db.runAsync('INSERT INTO reviews VALUES(?,?,?)',dayId(days(anchor,-7)),'Keşfet akışını tamamla.','movie');
    await db.runAsync("INSERT INTO meta VALUES('demo-prepared','1')");
  });
}

export function restoreDatabase(source: Db) {
  const operation = pending.then(async()=>{
    await migrate(source);
    await SQLite.backupDatabaseAsync({sourceDatabase:source,destDatabase:await openDb()});
    for (const listener of listeners)listener();
  });
  pending=operation.catch(()=>undefined);
  return operation;
}
