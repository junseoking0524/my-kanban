export const uid=()=>crypto.randomUUID();
export function validProject(p){
 if(!p||typeof p.id!=='string'||!/^[-\w]{1,100}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>160||typeof p.description!=='string'||p.description.length>10000||typeof p.archived!=='boolean'||!Array.isArray(p.nodes)||p.nodes.length>300||!Array.isArray(p.edges)||p.edges.length>600||!Array.isArray(p.regions)||p.regions.length>60||!Array.isArray(p.roles)||p.roles.length>60)return false;
 const ids=new Set(p.nodes.map(n=>n?.id)),roles=new Set(p.roles.map(r=>r?.id));
 const str=(x,max)=>typeof x==='string'&&x.length<=max;
 if(ids.size!==p.nodes.length||roles.size!==p.roles.length||!p.roles.every(r=>r&&str(r.id,100)&&r.id&&str(r.name,100)&&r.name.trim()))return false;
 if(!p.nodes.every(n=>n&&str(n.id,100)&&n.id&&str(n.title,300)&&str(n.note,10000)&&str(n.blocker,4000)&&['task','gate'].includes(n.kind)&&['todo','doing','blocked','done'].includes(n.status)&&str(n.roleId,100)&&(!n.roleId||roles.has(n.roleId))&&Number.isFinite(n.duration)&&n.duration>=0&&n.duration<=100000&&['minute','hour','day'].includes(n.unit)&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&Math.abs(n.x)<=20000&&Math.abs(n.y)<=20000&&(!n.task||str(n.task.id,100)&&['work','personal'].includes(n.task.boardId))))return false;
 if(new Set(p.edges.map(e=>e?.id)).size!==p.edges.length||!p.edges.every(e=>e&&str(e.id,100)&&e.id&&ids.has(e.from)&&ids.has(e.to)&&e.from!==e.to&&str(e.label,300)))return false;
 if(new Set(p.regions.map(r=>r?.id)).size!==p.regions.length||!p.regions.every(r=>r&&str(r.id,100)&&r.id&&str(r.name,160)&&['candidate','automated'].includes(r.mode)&&Array.isArray(r.nodeIds)&&r.nodeIds.length>0&&new Set(r.nodeIds).size===r.nodeIds.length&&r.nodeIds.every(id=>ids.has(id))))return false;
 return JSON.stringify(p).length<700000;
}
export function createProject(name='새 프로젝트'){
 return {id:uid(),name,description:'',archived:false,nodes:[],edges:[],regions:[],roles:[{id:uid(),name:'나'},{id:uid(),name:'자동화'}],updatedAt:new Date().toISOString(),revision:'',dirty:true};
}
export function createNode(kind='task',x=80,y=90){return {id:uid(),title:kind==='gate'?'승인 / 조건 확인':'새 업무',kind,status:'todo',roleId:'',duration:0,unit:'minute',note:'',blocker:'',x,y};}
export const minutes=n=>n.duration*({minute:1,hour:60,day:1440}[n.unit]||1);
export function affected(p,id){const seen=new Set([id]),pending=[id];while(pending.length){const from=pending.shift();for(const e of p.edges.filter(e=>e.from===from)){const node=p.nodes.find(n=>n.id===e.to);if(!node||node.status==='done'||seen.has(e.to))continue;seen.add(e.to);pending.push(e.to);}}seen.delete(id);return [...seen];}
export function layout(p){
 // Kahn levels for DAGs; nodes in cycles retain a finite fallback column.
 const degree=new Map(p.nodes.map(n=>[n.id,0])),level=new Map(p.nodes.map(n=>[n.id,0]));
 for(const e of p.edges)degree.set(e.to,(degree.get(e.to)||0)+1);
 const queue=p.nodes.filter(n=>!degree.get(n.id)).map(n=>n.id),visited=new Set();
 while(queue.length){const id=queue.shift();visited.add(id);for(const e of p.edges.filter(e=>e.from===id)){level.set(e.to,Math.max(level.get(e.to)||0,(level.get(id)||0)+1));degree.set(e.to,degree.get(e.to)-1);if(degree.get(e.to)===0)queue.push(e.to);}}
 const rows=new Map();return p.nodes.map(n=>{const col=visited.has(n.id)?Math.min(level.get(n.id)||0,55):0;const row=rows.get(col)||0;rows.set(col,row+1);return {...n,x:80+col*290,y:90+row*150};});
}
export function repeatProject(p){const next=createProject(p.name+' · 새 실행'),ids=new Map(p.nodes.map(n=>[n.id,uid()]));return {...next,description:p.description,roles:p.roles.map(r=>({...r})),nodes:p.nodes.map(n=>{const {task,...rest}=n;return {...rest,id:ids.get(n.id),status:'todo',blocker:''};}),edges:p.edges.map(e=>({...e,id:uid(),from:ids.get(e.from),to:ids.get(e.to)})),regions:p.regions.map(r=>({...r,id:uid(),nodeIds:r.nodeIds.map(id=>ids.get(id))}))};}
