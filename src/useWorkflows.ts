import {useEffect,useRef,useState} from 'react';
import {upgradeExampleLayout} from '../lib/workflow-editing.js';
import {validProject} from '../lib/workflow.js';
import type {FlowProject} from './workflow-types';
const KEY='kanban.workflows.v1';
function cached(){try{const raw=localStorage.getItem(KEY);if(!raw)return [];const p=JSON.parse(raw);return Array.isArray(p)&&p.every(validProject)?p:[];}catch{return [];}}
export function useWorkflows(){
 const [projects,setProjects]=useState<FlowProject[]>(cached),[ready,setReady]=useState(false),[error,setError]=useState(''),[saving,setSaving]=useState(false),[retry,setRetry]=useState(0);
 const ref=useRef(projects);ref.current=projects;
 const busy=useRef(false),blocked=useRef(new Set<string>());
 const persist=(next:FlowProject[])=>{try{const old=localStorage.getItem(KEY);if(old){try{const parsed=JSON.parse(old);if(!Array.isArray(parsed)||!parsed.every(validProject))localStorage.setItem(KEY+'.recovery',old);}catch{localStorage.setItem(KEY+'.recovery',old);}}localStorage.setItem(KEY,JSON.stringify(next));}catch{setError('기기 저장 공간이 부족합니다. 백업을 내려받아 주세요.');}};
 const commit=(fn:(current:FlowProject[])=>FlowProject[])=>{const next=fn(ref.current);ref.current=next;persist(next);setProjects(next);};
 useEffect(()=>{let alive=true;setReady(false);(async()=>{try{const res=await fetch('/api/workflows');const data=await res.json();if(!res.ok)throw Error(data.error||'클라우드 연결 실패');if(!Array.isArray(data.projects)||!data.projects.every(validProject))throw Error('저장 데이터를 확인하지 못했습니다. 기기 복구본을 유지합니다.');if(!alive)return;commit(local=>{const merged=[...data.projects];for(const p of local){const i=merged.findIndex(r=>r.id===p.id);if(i<0)merged.push(p);else if(p.dirty)merged[i]=p;}return merged.map(upgradeExampleLayout);});setReady(true);setError('');}catch(e){if(alive)setError(String(e instanceof Error?e.message:e));}})();return()=>{alive=false;};},[retry]);
 useEffect(()=>{if(!ready||busy.current)return;const p=projects.find(p=>p.dirty&&!blocked.current.has(p.id));if(!p)return;
 const timer=setTimeout(async()=>{busy.current=true;setSaving(true);const snapshot=JSON.stringify(p);try{const res=await fetch('/api/workflows',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project:p})});const data=await res.json();if(!res.ok)throw Error(res.status===409?'다른 기기의 변경과 충돌했습니다. 현재 내용을 복제해 보관하거나 백업 후 다시 연결하세요.':data.error||'클라우드 저장 실패');commit(all=>all.map(now=>now.id===p.id?{...now,revision:data.revision,dirty:JSON.stringify(now)!==snapshot}:now));if(!blocked.current.size)setError('');}catch(e){blocked.current.add(p.id);setError(String(e instanceof Error?e.message:e));}finally{busy.current=false;setSaving(false);}},700);return()=>clearTimeout(timer);
 },[projects,ready,saving]);
 const change=(id:string,fn:(p:FlowProject)=>FlowProject)=>commit(all=>all.map(p=>p.id===id?{...fn(p),dirty:true,updatedAt:new Date().toISOString()}:p));
 const add=(p:FlowProject)=>commit(all=>[...all,{...p,revision:'',dirty:true}]);
 return {projects,change,add,error,saving,ready,pending:projects.some(p=>p.dirty),retry:()=>{blocked.current.clear();setRetry(v=>v+1);}};
}

