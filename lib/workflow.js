export const uid=()=>crypto.randomUUID();
export function validProject(p){
 if(!p||typeof p.id!=='string'||!/^[-\w]{1,100}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>160||typeof p.description!=='string'||p.description.length>10000||typeof p.archived!=='boolean'||!Array.isArray(p.nodes)||p.nodes.length>300||!Array.isArray(p.edges)||p.edges.length>600||!Array.isArray(p.regions)||p.regions.length>60||!Array.isArray(p.roles)||p.roles.length>60)return false;
 const ids=new Set(p.nodes.map(n=>n?.id)),roles=new Set(p.roles.map(r=>r?.id));
 const str=(x,max)=>typeof x==='string'&&x.length<=max;
 if(ids.size!==p.nodes.length||roles.size!==p.roles.length||!p.roles.every(r=>r&&str(r.id,100)&&r.id&&str(r.name,100)&&r.name.trim()))return false;
 if(!p.nodes.every(n=>n&&str(n.id,100)&&n.id&&str(n.title,300)&&str(n.note,10000)&&str(n.blocker,4000)&&['task','gate'].includes(n.kind)&&['todo','doing','blocked','done'].includes(n.status)&&str(n.roleId,100)&&(!n.roleId||roles.has(n.roleId))&&Number.isFinite(n.duration)&&n.duration>=0&&n.duration<=100000&&['minute','hour','day'].includes(n.unit)&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&Math.abs(n.x)<=20000&&Math.abs(n.y)<=20000&&(!n.task||str(n.task.id,100)&&['work','personal'].includes(n.task.boardId))))return false;
 if(new Set(p.edges.map(e=>e?.id)).size!==p.edges.length||!p.edges.every(e=>e&&str(e.id,100)&&e.id&&ids.has(e.from)&&ids.has(e.to)&&e.from!==e.to&&str(e.label,300)))return false;
 if(new Set(p.regions.map(r=>r?.id)).size!==p.regions.length||!p.regions.every(r=>r&&str(r.id,100)&&r.id&&str(r.name,160)&&['candidate','automated','group'].includes(r.mode)&&(!r.kind||['group','summary'].includes(r.kind))&&(r.collapsed===undefined||typeof r.collapsed==='boolean')&&Array.isArray(r.nodeIds)&&r.nodeIds.length>0&&new Set(r.nodeIds).size===r.nodeIds.length&&r.nodeIds.every(id=>ids.has(id))))return false;
 if(p.snapToGrid!==undefined&&typeof p.snapToGrid!=='boolean')return false;
 const summaryIds=p.regions.filter(r=>r.kind==='summary').flatMap(r=>r.nodeIds);if(new Set(summaryIds).size!==summaryIds.length)return false;
 return JSON.stringify(p).length<700000;
}
export function createProject(name='New project'){
 return {id:uid(),name,description:'',archived:false,nodes:[],edges:[],regions:[],roles:[{id:uid(),name:'Me'},{id:uid(),name:'Automation'}],updatedAt:new Date().toISOString(),revision:'',dirty:true};
}
export function createNode(kind='task',x=80,y=90){return {id:uid(),title:kind==='gate'?'Approval / condition':'New task',kind,status:'todo',roleId:'',duration:0,unit:'minute',note:'',blocker:'',x,y};}
export const minutes=n=>n.duration*({minute:1,hour:60,day:1440}[n.unit]||1);
export function affected(p,id){const seen=new Set([id]),pending=[id];while(pending.length){const from=pending.shift();for(const e of p.edges.filter(e=>e.from===from)){const node=p.nodes.find(n=>n.id===e.to);if(!node||node.status==='done'||seen.has(e.to))continue;seen.add(e.to);pending.push(e.to);}}seen.delete(id);return [...seen];}
export function layout(p){
 // Place disconnected flows sequentially left-to-right. Only actual branches (or deliberately
 // aligned isolated tasks) share a column; a long sequence never wraps into a second row.
 const adjacency=new Map(p.nodes.map(n=>[n.id,new Set()])),degree=new Map(p.nodes.map(n=>[n.id,0]));
 for(const e of p.edges){adjacency.get(e.from)?.add(e.to);adjacency.get(e.to)?.add(e.from);degree.set(e.to,(degree.get(e.to)||0)+1);}
 const isolated=p.nodes.filter(n=>adjacency.get(n.id)?.size===0);
 for(const a of isolated)for(const b of isolated)if(a.id!==b.id&&a.x===b.x){adjacency.get(a.id).add(b.id);}
 const seen=new Set(),positions=new Map();let offset=0;
 for(const first of p.nodes){if(seen.has(first.id))continue;const stack=[first.id],component=new Set();while(stack.length){const id=stack.pop();if(component.has(id))continue;component.add(id);seen.add(id);for(const next of adjacency.get(id)||[])stack.push(next);}
  const ns=p.nodes.filter(n=>component.has(n.id)),levels=new Map(ns.map(n=>[n.id,0])),deg=new Map(ns.map(n=>[n.id,degree.get(n.id)||0])),queue=ns.filter(n=>!deg.get(n.id)).map(n=>n.id),done=new Set();
  while(queue.length){const id=queue.shift();done.add(id);for(const e of p.edges.filter(e=>e.from===id)){levels.set(e.to,Math.max(levels.get(e.to)||0,(levels.get(id)||0)+1));deg.set(e.to,deg.get(e.to)-1);if(!deg.get(e.to))queue.push(e.to);}}
  let fallback=Math.max(-1,...[...done].map(id=>levels.get(id)||0))+1;for(const n of ns)if(!done.has(n.id))levels.set(n.id,fallback++);
  const rows=new Map();for(const n of ns){const col=Math.min(offset+(levels.get(n.id)||0),55),row=rows.get(col)||0;rows.set(col,row+1);positions.set(n.id,{x:80+col*290,y:90+row*200});}
  offset+=Math.max(0,...levels.values())+1;
 }
 return p.nodes.map(n=>({...n,...positions.get(n.id)}));
}
export function repeatProject(p){const next=createProject(p.name+' · 새 실행'),ids=new Map(p.nodes.map(n=>[n.id,uid()]));return {...next,description:p.description,roles:p.roles.map(r=>({...r})),nodes:p.nodes.map(n=>{const {task,...rest}=n;return {...rest,id:ids.get(n.id),status:'todo',blocker:''};}),edges:p.edges.map(e=>({...e,id:uid(),from:ids.get(e.from),to:ids.get(e.to)})),regions:p.regions.map(r=>({...r,id:uid(),nodeIds:r.nodeIds.map(id=>ids.get(id))}))};}

