import {useRef,useState} from "react";

const EMBED_URL="https://app.xmind.com/embed/4s3u3T3b";

export default function XmindView(){
  const [version,setVersion]=useState(0);
  const [notice,setNotice]=useState("");
  const frame=useRef<HTMLDivElement>(null);
  const fullscreen=async()=>{
    try{
      if(!frame.current?.requestFullscreen){setNotice("이 브라우저에서는 ‘새 창에서 열기’를 이용해 주세요.");return;}
      await frame.current.requestFullscreen();setNotice("");
    }catch{setNotice("전체 화면을 열지 못했습니다. ‘새 창에서 열기’를 이용해 주세요.");}
  };
  return <section aria-label="Xmind 공유 마인드맵" style={{width:"100%",minWidth:0}}>
    <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:10}}>
      <span style={{fontSize:12,color:"#71717a",flex:1,minWidth:160}}>연결한 Xmind 마인드맵</span>
      <button className="btn-light" onClick={()=>setVersion(v=>v+1)} style={{padding:"8px 12px",borderRadius:8}}>새로고침</button>
      <button className="btn-light" onClick={fullscreen} style={{padding:"8px 12px",borderRadius:8}}>전체 화면</button>
      <a href={EMBED_URL} target="_blank" rel="noopener noreferrer" style={{fontSize:12,color:"#52525b",padding:"8px 4px"}}>새 창에서 열기 ↗</a>
    </div>
    <div ref={frame} style={{height:"max(460px, calc(100dvh - 205px))",width:"100%",background:"#fff",border:"1px solid #e4e4e7",borderRadius:12,overflow:"hidden",display:"flex"}}>
      <iframe key={version} title="연결한 Xmind 마인드맵" src={EMBED_URL} allow="fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" style={{width:"100%",height:"100%",border:0,flex:1}}/>
    </div>
    <p style={{fontSize:11,color:"#71717a",lineHeight:1.6,margin:"9px 0"}}>Xmind의 공유 화면입니다. 내용 수정은 Xmind에서 진행해 주세요. 표시되지 않으면 공유 설정을 확인하거나 새 창에서 열어 주세요.</p>
    {notice&&<p role="status" style={{fontSize:12,color:"#71717a"}}>{notice}</p>}
  </section>;
}
