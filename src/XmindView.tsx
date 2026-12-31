import {useEffect,useRef,useState} from "react";

type MapLink={id:string;name:string;embedUrl:string;editUrl:string;favorite:boolean};
const KEY="kanban.xmind-links.v1",ACTIVE="kanban.xmind-active.v1";
const INITIAL:MapLink={id:"original",name:"내 Xmind",embedUrl:"https://app.xmind.com/embed/4s3u3T3b",editUrl:"",favorite:true};
const field={width:"100%",padding:"10px 12px",border:"1px solid #d4d4d8",borderRadius:8,fontSize:13,boxSizing:"border-box" as const};
const button={padding:"8px 12px",borderRadius:8,minHeight:36,fontSize:12};
function xmindUrl(raw:string,embed=false){
  const value=raw.trim();if(!value)return "";
  const source=value.startsWith("<")?value.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]:value;
  if(!source)throw Error("iframe 코드나 Xmind 링크를 붙여넣어 주세요.");
  let url:URL;try{url=new URL(source.replace(/&amp;/g,"&"));}catch{throw Error("올바른 Xmind 주소를 입력해 주세요.");}
  if(url.protocol!=="https:"||!["app.xmind.com","xmind.com","www.xmind.com","xmind.app","www.xmind.app"].includes(url.hostname)||url.username||url.password||url.port)throw Error("https로 시작하는 Xmind 공식 주소만 등록할 수 있습니다.");
  if(embed&&(url.hostname!=="app.xmind.com"||!/^\/embed\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)))throw Error("미리보기에는 Share → Embed에서 복사한 코드를 넣어 주세요. 일반 주소는 아래 원본 편집 링크에 넣을 수 있습니다.");
  return url.href;
}
function validateList(value:unknown):MapLink[]{
  if(!Array.isArray(value)||value.length>100)throw Error("등록 목록은 최대 100개까지 불러올 수 있습니다.");
  const ids=new Set<string>();
  return value.map(v=>{
    if(!v||typeof v.id!=="string"||!v.id||ids.has(v.id)||typeof v.name!=="string"||!v.name.trim()||v.name.length>80||typeof v.embedUrl!=="string"||typeof v.editUrl!=="string"||typeof v.favorite!=="boolean")throw Error("등록 목록 형식이 올바르지 않습니다.");
    ids.add(v.id);const embedUrl=xmindUrl(v.embedUrl,true),editUrl=xmindUrl(v.editUrl);if(!embedUrl&&!editUrl)throw Error("맵 주소가 필요합니다.");
    return {id:v.id,name:v.name,embedUrl,editUrl,favorite:v.favorite};
  });
}
export default function XmindView(){
  const [maps,setMaps]=useState<MapLink[]>(()=>{try{const data=localStorage.getItem(KEY);return data?validateList(JSON.parse(data)):[INITIAL];}catch{return [INITIAL];}});
  const [activeId,setActiveId]=useState(()=>{try{return localStorage.getItem(ACTIVE)||INITIAL.id;}catch{return INITIAL.id;}});
  const [version,setVersion]=useState(0),[notice,setNotice]=useState("");
  const [form,setForm]=useState<MapLink|null>(null),[error,setError]=useState("");
  const [query,setQuery]=useState("");
  const frame=useRef<HTMLDivElement>(null),nameField=useRef<HTMLInputElement>(null),importFile=useRef<HTMLInputElement>(null);
  const refreshPending=useRef(false);
  const active=maps.find(m=>m.id===activeId)||maps[0];
  useEffect(()=>{if(form)nameField.current?.focus();},[form?.id]);
  useEffect(()=>{
    const returned=()=>{if(refreshPending.current&&document.visibilityState==="visible"){refreshPending.current=false;setVersion(v=>v+1);}};
    window.addEventListener("focus",returned);document.addEventListener("visibilitychange",returned);
    return ()=>{window.removeEventListener("focus",returned);document.removeEventListener("visibilitychange",returned);};
  },[]);
  const save=(next:MapLink[],id:string)=>{
    try{localStorage.setItem(KEY,JSON.stringify(next));setMaps(next);setActiveId(id);try{localStorage.setItem(ACTIVE,id);}catch{/* list saved */}setNotice("");return true;}
    catch{setNotice("등록 목록을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.");return false;}
  };
  const select=(id:string)=>{setActiveId(id);setNotice("");try{localStorage.setItem(ACTIVE,id);}catch{setNotice("최근 선택을 저장하지 못했습니다.");}};
  const edit=(map:MapLink)=>{setError("");setForm({...map});};
  const add=()=>{if(maps.length>=100){setNotice("맵은 최대 100개까지 등록할 수 있습니다.");return;}edit({id:crypto.randomUUID(),name:"",embedUrl:"",editUrl:"",favorite:true});};
  const submit=(event:React.FormEvent)=>{
    event.preventDefault();if(!form)return;
    try{
      const next={...form,name:form.name.trim(),embedUrl:xmindUrl(form.embedUrl,true),editUrl:xmindUrl(form.editUrl)};
      if(!next.name)throw Error("탭 이름을 입력해 주세요.");if(!next.embedUrl&&!next.editUrl)throw Error("미리보기 또는 원본 편집 링크를 하나 이상 입력해 주세요.");
      if(save(maps.some(m=>m.id===next.id)?maps.map(m=>m.id===next.id?next:m):[...maps,next],next.id)){setForm(null);setQuery("");setVersion(v=>v+1);}
    }catch(e){setError(e instanceof Error?e.message:"주소를 확인해 주세요.");}
  };
  const remove=()=>{
    if(!form||!confirm(`‘${form.name}’ 연결을 목록에서 제거할까요? Xmind 원본은 삭제되지 않습니다.`))return;
    const next=maps.filter(m=>m.id!==form.id);if(save(next,activeId===form.id?next[0]?.id||"":activeId))setForm(null);
  };
  const fullscreen=async()=>{
    try{if(!frame.current?.requestFullscreen){setNotice("이 브라우저에서는 ‘새 창 보기’를 이용해 주세요.");return;}await frame.current.requestFullscreen();}
    catch{setNotice("전체 화면을 열지 못했습니다. ‘새 창 보기’를 이용해 주세요.");}
  };
  const legacyBackup=async()=>{
    let cloud:any=null;let message="";
    try{const r=await fetch('/api/mindmaps');if(!r.ok)throw Error();cloud=await r.json();}catch{message="클라우드 기존 맵을 읽지 못해 기기 복구본만 백업했습니다.";}
    const data={version:1,exportedAt:new Date().toISOString(),cloud,localRaw:localStorage.getItem('kanban.mindmaps.v1')};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='legacy-mindmaps-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);if(message)setNotice(message);
  };
  const backup=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,maps},null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="xmind-links.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const restore=async(file?:File)=>{
    if(!file)return;
    try{
      if(file.size>300000)throw Error("등록 목록 파일이 너무 큽니다.");const data=JSON.parse(await file.text());if(data.version!==1)throw Error("지원하지 않는 백업 형식입니다.");const incoming=validateList(data.maps);
      const next=[...maps];let added=0;for(const m of incoming){if(!next.some(n=>n.embedUrl===m.embedUrl&&n.editUrl===m.editUrl)){next.push({...m,id:crypto.randomUUID()});added++;}}
      if(next.length>100)throw Error("등록 가능한 맵 개수는 100개입니다.");if(save(next,active?.id||next[0]?.id||""))setNotice(`${added}개 연결을 추가했습니다. 기존 목록은 유지됩니다.`);
    }catch(e){setNotice(e instanceof Error?e.message:"불러오지 못했습니다.");}
    finally{if(importFile.current)importFile.current.value="";}
  };
  const tabs=[...maps].sort((a,b)=>Number(b.favorite)-Number(a.favorite)).filter(m=>m.name.toLowerCase().includes(query.toLowerCase()));
  return <section aria-label="Xmind 공유 마인드맵" style={{width:"100%",minWidth:0}}>
    <h2 style={{fontSize:20,margin:'0 0 6px'}}>마인드맵</h2>
    <p style={{fontSize:12,color:'#71717a',lineHeight:1.7,margin:'0 0 14px'}}>Xmind를 탭으로 모아 보는 임베드 공간입니다. 편집은 원본에서 진행하세요.</p>
    <details style={{fontSize:11,color:'#71717a',marginBottom:12}}><summary>이전 자체 마인드맵 데이터 보관</summary><p>기존 자체 맵은 삭제하지 않았습니다. 필요할 때 원본 JSON을 백업할 수 있습니다.</p><button className="btn-light" style={button} onClick={()=>void legacyBackup()}>기존 자체 맵 백업</button></details>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:10}}>
      <input aria-label="Xmind 탭 검색" placeholder="맵 검색" value={query} onChange={e=>setQuery(e.target.value)} style={{...field,width:150,flex:"1 1 120px",maxWidth:240}}/>
      <button className="btn-dark" style={button} onClick={add}>+ 맵 추가</button>
      <button className="btn-light" style={button} onClick={backup}>목록 백업</button>
      <button className="btn-light" style={button} onClick={()=>importFile.current?.click()}>목록 불러오기</button>
      <input ref={importFile} type="file" accept=".json,application/json" aria-label="Xmind 연결 목록 파일" hidden onChange={e=>void restore(e.target.files?.[0])}/>
    </div>
    <div role="tablist" aria-label="Xmind 맵 목록" style={{display:"flex",gap:6,overflowX:"auto",paddingBottom:8,marginBottom:8}}>
      {tabs.map(m=><button key={m.id} id={`xmind-tab-${m.id}`} role="tab" aria-selected={active?.id===m.id} aria-controls="xmind-map-panel" className={active?.id===m.id?"btn-dark":"btn-light"} style={{...button,whiteSpace:"nowrap",flexShrink:0}} onClick={()=>select(m.id)} onKeyDown={e=>{const i=tabs.findIndex(t=>t.id===m.id);let n=i;if(e.key==="ArrowRight")n=(i+1)%tabs.length;else if(e.key==="ArrowLeft")n=(i-1+tabs.length)%tabs.length;else if(e.key==="Home")n=0;else if(e.key==="End")n=tabs.length-1;else return;e.preventDefault();select(tabs[n].id);document.getElementById(`xmind-tab-${tabs[n].id}`)?.focus();}}>{m.favorite?"★ ":""}{m.name}</button>)}
      {!tabs.length&&<span style={{fontSize:12,color:"#71717a",padding:8}}>{maps.length?"검색 결과가 없습니다.":"자주 쓰는 Xmind를 추가해 보세요."}</span>}
    </div>
    {active&&<div role="tabpanel" id="xmind-map-panel" aria-label={active.name}>
      <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",marginBottom:10}}>
        <strong style={{fontSize:13,marginRight:"auto",overflowWrap:"anywhere"}}>{active.name}</strong>
        <button className="btn-light" style={button} aria-label={active.favorite?"즐겨찾기 해제":"즐겨찾기 추가"} onClick={()=>save(maps.map(m=>m.id===active.id?{...m,favorite:!m.favorite}:m),active.id)}>{active.favorite?"★":"☆"}</button>
        <button className="btn-light" style={button} onClick={()=>edit(active)}>연결 설정</button>
        {active.embedUrl&&<><button className="btn-light" style={button} onClick={()=>setVersion(v=>v+1)}>새로고침</button><button className="btn-light" style={button} onClick={fullscreen}>전체 화면</button><a href={active.embedUrl} target="_blank" rel="noopener noreferrer" style={button}>새 창 보기 ↗</a></>}
        {active.editUrl?<a className="btn-dark" href={active.editUrl} target="_blank" rel="noopener noreferrer" onClick={()=>{refreshPending.current=true;}} style={{...button,textDecoration:"none"}}>원본 편집 ↗</a>:<button className="btn-dark" style={button} onClick={()=>edit(active)}>편집 링크 연결</button>}
      </div>
      {active.embedUrl?<div ref={frame} style={{height:"max(420px, calc(100dvh - 295px))",width:"100%",background:"#fff",border:"1px solid #e4e4e7",borderRadius:12,overflow:"hidden",display:"flex"}}>
        <iframe key={`${active.id}-${version}`} title={`${active.name} 미리보기`} src={active.embedUrl} allow="fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" style={{width:"100%",height:"100%",border:0,flex:1}}/>
      </div>:<div style={{padding:"40px 20px",textAlign:"center",background:"#fafafa",border:"1px solid #e4e4e7",borderRadius:12,fontSize:13,color:"#71717a"}}>바로가기 전용 맵입니다. ‘원본 편집’으로 Xmind에서 열어 주세요.<br/>공개하지 않을 맵은 편집 링크만 등록해도 됩니다.</div>}
      <p style={{fontSize:11,color:"#71717a",lineHeight:1.7,margin:"9px 0"}}>미리보기는 Xmind 공유 화면입니다. 편집 권한은 Xmind에서 관리하며, ‘원본 편집’ 후 돌아오면 미리보기를 새로고침합니다.<br/>연결 목록은 이 브라우저에 저장됩니다. 다른 기기에서는 ‘목록 백업 / 불러오기’를 이용해 주세요.</p>
    </div>}
    {notice&&<p role="status" style={{fontSize:12,color:"#71717a"}}>{notice}</p>}
    {form&&<div style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(24,24,27,.4)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}} onClick={e=>{if(e.target===e.currentTarget)setForm(null);}}>
      <form role="dialog" aria-modal="true" aria-labelledby="xmind-form-title" onSubmit={submit} onKeyDown={e=>{if(e.key==="Escape")setForm(null);if(e.key==="Tab"){const els=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input,textarea,button'));const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}} style={{width:500,maxWidth:"100%",maxHeight:"90dvh",overflowY:"auto",padding:22,background:"white",borderRadius:16,boxShadow:"0 16px 60px #0002"}}>
        <h2 id="xmind-form-title" style={{fontSize:17,margin:"0 0 18px"}}>Xmind 연결 설정</h2>
        <label style={{display:"block",fontSize:12,marginBottom:14}}>탭 이름<input ref={nameField} style={{...field,marginTop:6}} maxLength={80} required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
        <label style={{display:"block",fontSize:12,marginBottom:14}}>미리보기 코드 또는 Embed 주소 · 선택<textarea style={{...field,marginTop:6,resize:"vertical",minHeight:75}} placeholder={'<iframe src="https://app.xmind.com/embed/…"></iframe>'} value={form.embedUrl} onChange={e=>setForm({...form,embedUrl:e.target.value})}/></label>
        <label style={{display:"block",fontSize:12,marginBottom:10}}>원본 편집 링크 · 선택<input type="url" style={{...field,marginTop:6}} placeholder="Xmind에서 해당 맵을 편집 중인 주소를 복사" value={form.editUrl} onChange={e=>setForm({...form,editUrl:e.target.value})}/></label>
        <p style={{fontSize:11,color:"#71717a",lineHeight:1.6}}>미리보기와 편집 링크 중 하나만 넣어도 됩니다. 편집 링크는 브라우저에서 해당 맵을 연 주소를 사용하세요.</p>
        <label style={{fontSize:12,display:"flex",gap:6,alignItems:"center",margin:"12px 0"}}><input type="checkbox" checked={form.favorite} onChange={e=>setForm({...form,favorite:e.target.checked})}/>즐겨찾기 · 탭 앞쪽에 표시</label>
        {error&&<p role="alert" style={{fontSize:12,color:"#b91c1c"}}>{error}</p>}
        <div style={{display:"flex",gap:8,alignItems:"center",marginTop:18}}>{maps.some(m=>m.id===form.id)&&<button type="button" className="btn-light" style={{...button,color:"#b91c1c",marginRight:"auto"}} onClick={remove}>연결 제거</button>}<button type="button" className="btn-light" style={button} onClick={()=>setForm(null)}>취소</button><button type="submit" className="btn-dark" style={button}>저장</button></div>
      </form>
    </div>}
  </section>;
}

