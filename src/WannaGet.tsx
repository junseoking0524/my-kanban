import type {CSSProperties} from 'react';

export type PurchaseOffer={id:string;shop:string;price:number|null;shipping:number|null;url:string;note:string};
export function money(value:number|null|undefined){return typeof value==='number'&&Number.isFinite(value)?`₩${value.toLocaleString('ko-KR')}`:'미입력';}
export function offerTotal(o:PurchaseOffer){return o.price===null||!Number.isFinite(o.price)?null:o.price+(o.shipping??0);}
export function safeOfferUrl(value:string){try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}}
export function PurchaseEditor({price,offers,onChange}:{price?:number|null;offers?:PurchaseOffer[];onChange:(value:{price?:number|null;offers?:PurchaseOffer[]})=>void}){
 const rows=offers||[];
 const input:CSSProperties={width:'100%',padding:'8px 9px',border:'1px solid #d4d4d8',borderRadius:7,fontSize:12,minWidth:0};
 const amount=(v:string)=>v.trim()===''?null:Number(v.replace(/[^\d]/g,''));
 const patch=(id:string,key:keyof PurchaseOffer,value:string|number|null)=>onChange({offers:rows.map(o=>o.id===id?{...o,[key]:value}:o)});
 return <section aria-label="구매 가격과 구매처 비교" onKeyDown={e=>{if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey)e.stopPropagation();}} style={{display:'grid',gap:10}}>
  <label style={{display:'grid',gap:5,fontWeight:700,fontSize:12}}>예상 가격 / 예산 (원)<input aria-label="예상 가격" inputMode="numeric" value={price??''} onChange={e=>onChange({price:amount(e.target.value)})} placeholder="예: 150000" style={input}/></label>
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',fontSize:12,fontWeight:700}}>구매처 비교<button type="button" className="btn-light" onClick={()=>onChange({offers:[...rows,{id:crypto.randomUUID(),shop:'',price:null,shipping:null,url:'',note:''}]})} style={{padding:'5px 9px',borderRadius:6}}>+ 구매처</button></div>
  {!rows.length&&<p style={{fontSize:11,color:'#71717a',margin:0}}>구매처를 추가해 상품가와 배송비를 비교하세요.</p>}
  {rows.map((o,n)=><div key={o.id} style={{border:'1px solid #e4e4e7',borderRadius:10,padding:10,display:'grid',gap:7,background:'#fafafa'}}>
   <div style={{display:'flex',gap:6}}><input aria-label={`구매처 ${n+1}`} placeholder="구매처 이름" value={o.shop} onChange={e=>patch(o.id,'shop',e.target.value)} style={input}/><button type="button" aria-label={`구매처 ${n+1} 삭제`} onClick={()=>onChange({offers:rows.filter(x=>x.id!==o.id)})}>×</button></div>
   <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}}><label style={{fontSize:10,color:'#71717a'}}>상품가 (원)<input aria-label={`상품가 ${n+1}`} inputMode="numeric" value={o.price??''} onChange={e=>patch(o.id,'price',amount(e.target.value))} style={input}/></label><label style={{fontSize:10,color:'#71717a'}}>배송비 (빈칸은 0원)<input aria-label={`배송비 ${n+1}`} inputMode="numeric" value={o.shipping??''} onChange={e=>patch(o.id,'shipping',amount(e.target.value))} style={input}/></label></div>
   <input aria-label={`구매 링크 ${n+1}`} placeholder="구매 링크 https://…" value={o.url} onChange={e=>patch(o.id,'url',e.target.value)} style={input}/>
   <input aria-label={`비교 메모 ${n+1}`} placeholder="쿠폰, 옵션, 재고 등" value={o.note} onChange={e=>patch(o.id,'note',e.target.value)} style={input}/>
   <div style={{fontSize:12,fontWeight:700,textAlign:'right'}}>합계 {money(offerTotal(o))}</div>
  </div>)}
 </section>;
}
export function PurchaseSummary({price,offers=[],expanded=false}:{price?:number|null;offers?:PurchaseOffer[];expanded?:boolean}){
 const sorted=offers.map(o=>({o,total:offerTotal(o)})).sort((a,b)=>(a.total??Infinity)-(b.total??Infinity));
 const lowest=sorted.find(x=>x.total!==null)?.total;
 return <div style={{display:'grid',gap:5,marginTop:7,fontSize:11}}>
  {price!=null&&<div style={{fontWeight:700}}>예상 가격 {money(price)}</div>}
  {!expanded&&lowest!=null&&<div style={{color:'#36725c'}}>최저 합계 {money(lowest)} · {sorted[0].o.shop||'구매처'} · {offers.length}곳 비교</div>}
  {expanded&&sorted.length>0&&<div role="table" aria-label="구매처 가격 비교" style={{borderTop:'1px solid #e4e4e7',paddingTop:5}}>
   {sorted.map(({o,total})=>{const href=safeOfferUrl(o.url);return <div role="row" key={o.id} style={{padding:'6px 0',borderBottom:'1px solid #f0f0f0'}}>
    <div style={{display:'flex',gap:6,alignItems:'baseline',justifyContent:'space-between'}}><span role="cell">{href?<a href={href} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()} draggable={false} style={{color:'#345b80',textDecoration:'underline'}}>{o.shop||'구매처 열기'} ↗</a>:o.shop||'구매처'}</span><strong role="cell">{total!==null&&total===lowest&&<span style={{color:'#36725c',fontSize:9,marginRight:4}}>최저</span>}{money(total)}</strong></div>
    <div style={{fontSize:10,color:'#71717a',marginTop:2}}>상품 {money(o.price)} + 배송 {money(o.shipping??0)}{o.note?` · ${o.note}`:''}</div>
   </div>})}
  </div>}
  {expanded&&!offers.length&&<div style={{color:'#8a8d96'}}>카드를 열어 구매처와 가격을 비교해 보세요.</div>}
 </div>;
}
