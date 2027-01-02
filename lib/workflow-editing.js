import {uid} from './workflow.js';
export const NODE_W=220,NODE_H=140;
export function snapPositions(p,positions,enabled=true){
 if(!enabled)return Object.fromEntries(Object.entries(positions).map(([id,v])=>[id,{x:Math.max(-20000,Math.min(20000,v.x)),y:Math.max(-20000,Math.min(20000,v.y))}]));
 const entries=Object.entries(positions);if(!entries.length)return positions;
 const [firstId,first]=entries[0];let dx=Math.round(first.x/20)*20-first.x,dy=Math.round(first.y/20)*20-first.y;
 const others=p.nodes.filter(n=>!positions[n.id]);
 const nearX=others.map(n=>n.x-first.x).filter(d=>Math.abs(d)<14).sort((a,b)=>Math.abs(a)-Math.abs(b))[0];
 const nearY=others.map(n=>n.y-first.y).filter(d=>Math.abs(d)<14).sort((a,b)=>Math.abs(a)-Math.abs(b))[0];
 if(nearX!==undefined)dx=nearX;if(nearY!==undefined)dy=nearY;
 return Object.fromEntries(entries.map(([id,v])=>[id,{x:Math.max(-20000,Math.min(20000,v.x+dx)),y:Math.max(-20000,Math.min(20000,v.y+dy))}]));
}
export function parallelize(p,ids){
 const set=new Set(ids),chosen=p.nodes.filter(n=>set.has(n.id)).sort((a,b)=>a.y-b.y||a.x-b.x);if(chosen.length<2)return p;
 const x=Math.max(...chosen.map(n=>n.x)),gap=Math.min(200,Math.floor(39800/(chosen.length-1))),y=Math.max(-19900,Math.min(...chosen.map(n=>n.y),19900-gap*(chosen.length-1)));
 const incoming=p.edges.filter(e=>!set.has(e.from)&&set.has(e.to)),outgoing=p.edges.filter(e=>set.has(e.from)&&!set.has(e.to));
 const result=p.edges.filter(e=>!set.has(e.from)&&!set.has(e.to));const seen=new Set(result.map(e=>e.from+'|'+e.to+'|'+e.label));
 const push=(from,to,label,old)=>{const key=from+'|'+to+'|'+label;if(seen.has(key))return;seen.add(key);result.push({id:old||uid(),from,to,label});};
 for(const e of incoming)for(const n of chosen)push(e.from,n.id,e.label,n.id===e.to?e.id:undefined);
 for(const e of outgoing)for(const n of chosen)push(n.id,e.to,e.label,n.id===e.from?e.id:undefined);
 return {...p,nodes:p.nodes.map(n=>set.has(n.id)?{...n,x,y:y+chosen.findIndex(c=>c.id===n.id)*gap}:n),edges:result};
}
export function duplicateNodes(p,ids){
 const set=new Set(ids),copy=p.nodes.filter(n=>set.has(n.id));if(p.nodes.length+copy.length>300)return p;
 const remap=new Map(copy.map(n=>[n.id,uid()])),shiftX=copy.length?Math.max(...p.nodes.map(n=>n.x))+290-Math.min(...copy.map(n=>n.x)):0;const nodes=copy.map(n=>{const {task,...rest}=n;return {...rest,id:remap.get(n.id),x:Math.min(19700,n.x+shiftX),y:Math.min(19800,n.y),status:'todo',blocker:''};});
 return {...p,nodes:[...p.nodes,...nodes],edges:[...p.edges,...p.edges.filter(e=>set.has(e.from)&&set.has(e.to)).map(e=>({...e,id:uid(),from:remap.get(e.from),to:remap.get(e.to)}))]};
}
export function visibleWorkflow(p){
 const collapsed=p.regions.filter(r=>r.kind==='summary'&&r.collapsed),proxy=new Map();for(const r of collapsed)for(const id of r.nodeIds)proxy.set(id,'summary:'+r.id);
 const nodes=p.nodes.filter(n=>!proxy.has(n.id)).map(n=>({...n,sourceIds:[n.id]}));
 for(const r of collapsed){const children=p.nodes.filter(n=>r.nodeIds.includes(n.id));if(!children.length)continue;nodes.push({id:'summary:'+r.id,title:r.name,kind:'summary',regionId:r.id,sourceIds:children.map(n=>n.id),x:Math.min(...children.map(n=>n.x)),y:Math.min(...children.map(n=>n.y)),status:children.some(n=>n.status==='blocked')?'blocked':children.every(n=>n.status==='done')?'done':children.some(n=>n.status==='doing')?'doing':'todo',roleId:'',duration:children.reduce((a,n)=>a+n.duration*({minute:1,hour:60,day:1440}[n.unit]||1),0),unit:'minute',note:'',blocker:'',count:children.length});}
 const edges=[],pairs=new Map();for(const e of p.edges){const from=proxy.get(e.from)||e.from,to=proxy.get(e.to)||e.to;if(from===to)continue;const key=from+'|'+to;const existing=pairs.get(key);if(existing){existing.sourceIds.push(e.id);if(e.label&&!existing.label.split(' / ').includes(e.label))existing.label+=shortLabel(existing.label,e.label);}else{const edge={...e,from,to,sourceIds:[e.id]};pairs.set(key,edge);edges.push(edge);}}
 return {nodes,edges,proxy};
}
function shortLabel(current,next){return current?(' / '+next):next;}
export function routeOrthogonal(a,b,nodes=[]){
 const x1=a.x+NODE_W,y1=a.y+70,x2=b.x,y2=b.y+70,lead=24;
 const obstacles=nodes.filter(n=>n.id!==a.id&&n.id!==b.id);
 const clear=points=>points.slice(1).every((v,i)=>{const u=points[i];return !obstacles.some(n=>{const l=n.x-10,r=n.x+NODE_W+10,t=n.y-10,d=n.y+NODE_H+10;return u.x===v.x?u.x>l&&u.x<r&&Math.max(u.y,v.y)>t&&Math.min(u.y,v.y)<d:u.y>t&&u.y<d&&Math.max(u.x,v.x)>l&&Math.min(u.x,v.x)<r;});});
 let points;
 if(x2>=x1+lead*2){const mid=(x1+x2)/2;points=[{x:x1,y:y1},{x:mid,y:y1},{x:mid,y:y2},{x:x2,y:y2}];if(!clear(points))points=null;}
 if(!points){const between=obstacles.filter(n=>n.x+NODE_W>=Math.min(x1,x2)-lead&&n.x<=Math.max(x1,x2)+lead);const top=Math.min(y1,y2,...between.map(n=>n.y))-35,bottom=Math.max(y1,y2,...between.map(n=>n.y+NODE_H))+35;const candidates=[(y1+y2)/2,top,bottom];
  const routes=candidates.map(y=>[{x:x1,y:y1},{x:x1+lead,y:y1},{x:x1+lead,y},{x:x2-lead,y},{x:x2-lead,y:y2},{x:x2,y:y2}]);
  points=routes.filter(clear).sort((a,b)=>length(a)-length(b))[0]||routes[1];
 }
 points=points.filter((p,i)=>!i||p.x!==points[i-1].x||p.y!==points[i-1].y);
 const d=points.map((v,i)=>!i?`M${v.x} ${v.y}`:v.x===points[i-1].x?`V${v.y}`:`H${v.x}`).join(' ');
 const segments=points.slice(1).map((v,i)=>({a:points[i],b:v,d:Math.abs(v.x-points[i].x)+Math.abs(v.y-points[i].y)}));const best=segments.filter(s=>s.a.y===s.b.y).sort((a,b)=>b.d-a.d)[0]||segments[0];
 return {d,points,labelX:best?(best.a.x+best.b.x)/2:x1,labelY:best?(best.a.y+best.b.y)/2-9:y1};
}
function length(points){return points.slice(1).reduce((a,p,i)=>a+Math.abs(p.x-points[i].x)+Math.abs(p.y-points[i].y),0);}
// Only untouched, built-in two-row samples are upgraded. Custom/manual positions stay intact.
export function upgradeExampleLayout(p){
 if(!['example-clinic-content-v1','example-watch-review-v1','example-company-promotion-v1'].includes(p.id)||p.nodes.length<5||!p.nodes.every((n,i)=>n.x===80+(i%4)*290&&n.y===90+Math.floor(i/4)*240))return p;
 return {...p,nodes:p.nodes.map((n,i)=>({...n,x:80+i*290,y:90})),dirty:true,updatedAt:new Date().toISOString()};
}
