import { emptyProjectDocs, type Data, type Media, type Milestone, type Project } from './model';
import { technologyById } from './technologies';

export type ReadmeImage={name:string;path:string;media:Media};
type TextBlock={heading:string;lines:string[];list?:boolean;commands?:string};
type IssueBlock={title:string;problem:string;solution:string};
export type ReadmeDocument={
  title:string;intro:string;release?:string;logo?:ReadmeImage;images:ReadmeImage[];blocks:TextBlock[];
  links:{label:string;url:string}[];issues:IssueBlock[];
};

function imagePath(media:Media,stem:string){
  const extension=media.file.match(/\.[a-z0-9]{1,8}$/i)?.[0]??'.jpg';
  return 'docs/images/'+stem+extension.toLowerCase();
}

function publicLink(value:string){
  try {
    const url=new URL(value.trim());
    return (url.protocol==='https:'||url.protocol==='http:')&&!url.username&&!url.password?url.href:'';
  } catch {return '';}
}

export function createReadme(project:Project,data:Data,milestone:Milestone|undefined,includeIssues:boolean,includeDecisions:boolean):ReadmeDocument {
  const fields=data.projectDocs[project.id]??emptyProjectDocs;
  const scopedTasks=new Set(milestone?.taskIds);
  const taskIds=new Set(data.tasks.filter(task=>task.projectId===project.id&&(!milestone||scopedTasks.has(task.id)))
    .map(task=>task.id));
  const assets=data.media.filter(item=>item.projectId===project.id);
  const logo=assets.find(item=>item.kind==='logo');
  const images=assets.filter(item=>item.kind==='gallery').map((media,index)=>({
    name:media.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim()||('Ekran görüntüsü '+(index+1)),
    path:imagePath(media,'screenshot-'+String(index+1).padStart(2,'0')),media,
  }));
  const blocks:TextBlock[]=[];
  const tech=project.tech.map(id=>technologyById.get(id)?.name).filter((name):name is string=>!!name);
  if(tech.length)blocks.push({heading:'Kullanılan teknolojiler',lines:tech,list:true});
  const purpose=[fields.category&&'Proje alanı — '+fields.category,fields.purpose&&'Yapılış amacı — '+fields.purpose,fields.goal,
    fields.audience&&'Hedef kitle — '+fields.audience].filter(Boolean);
  if(purpose.length)blocks.push({heading:'Projenin amacı',lines:purpose});
  const highlights=fields.highlights.split(/\r?\n/).map(line=>line.trim().replace(/^[-•]\s+/,'')).filter(Boolean);
  if(highlights.length)blocks.push({heading:'Öne çıkan özellikler',lines:highlights,list:true});
  if(fields.usage)blocks.push({heading:'Nasıl çalışır?',lines:[fields.usage]});
  if(fields.requirements||fields.installation)blocks.push({heading:'Kurulum ve çalıştırma',
    lines:fields.requirements?['Gereksinimler — '+fields.requirements]:[],commands:fields.installation||undefined});
  if(includeDecisions){
    const decisions=data.decisions.filter(entry=>entry.projectId===project.id);
    if(decisions.length)blocks.push({heading:'Proje kararları',lines:decisions.map(entry=>entry.title+' — '+entry.reason),list:true});
  }
  return {
    title:project.name,intro:project.description,release:milestone?.name,
    logo:logo?{name:project.name+' logosu',path:imagePath(logo,'logo'),media:logo}:undefined,
    images,blocks,
    links:[{label:'Kaynak kod',url:publicLink(fields.repository)},{label:'Canlı sürüm / demo',url:publicLink(fields.demo)}].filter(link=>link.url),
    issues:includeIssues?data.issues.filter(issue=>taskIds.has(issue.taskId))
      .map(({title,problem,solution})=>({title,problem,solution})):[],
  };
}

function md(value:string){
  return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/([\\`*_{}[\]()#!|])/g,'\\$1');
}
const inline=(value:string)=>md(value.replace(/\s+/g,' ').trim());
const html=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

export function renderReadme(document:ReadmeDocument){
  const {title,intro,release,logo,images,blocks,links,issues}=document;
  const out:string[]=[];
  if(logo)out.push('<p align="center">\n  <img src="./'+logo.path+'" alt="'+html(logo.name)+'" width="104">\n</p>');
  out.push('<h1 align="center">'+html(title)+'</h1>');
  if(intro)out.push(md(intro));
  if(release)out.push('**Sürüm** · '+inline(release));
  if(links.length)out.push(links.map(link=>'['+link.label+'](<'+link.url.replace(/>/g,'%3E')+'>)').join(' · '));
  for(const block of blocks){
    if(!block.lines.length&&!block.commands)continue;
    out.push('## '+inline(block.heading));
    if(block.lines.length)out.push(block.list?block.lines.map(line=>'- '+inline(line)).join('\n'):block.lines.map(md).join('\n\n'));
    if(block.commands)out.push(block.commands.split(/\r?\n/).map(line=>'    '+line).join('\n'));
  }
  if(images.length){
    out.push('## Ekran görüntüleri');
    for(const image of images)out.push('!['+inline(image.name)+'](./'+image.path+')');
  }
  if(issues.length){
    out.push('## Karşılaşılan hatalar ve çözümler');
    for(const issue of issues)out.push(
      '### '+inline(issue.title),
      '**Sorun**\n\n'+md(issue.problem),
      '**Çözüm**\n\n'+(md(issue.solution)||'Çözüm henüz kaydedilmedi.'),
    );
  }
  return out.join('\n\n')+'\n';
}
