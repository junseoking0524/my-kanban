import {useRef,useState,type ReactNode,type PointerEvent} from 'react';

export function SelectionCanvas({children,disabled,selection,onSelection}:{children:ReactNode;disabled:boolean;selection:Set<string>;onSelection:(keys:string[])=>void}){
 const root=useRef<HTMLDivElement>(null);
 const gesture=useRef<{id:number;x:number;y:number;base:Set<string>;active:boolean}|null>(null);
 const [box,setBox]=useState<{left:number;top:number;width:number;height:number}|null>(null);
 const finish=()=>{gesture.current=null;setBox(null);};
 const update=(e:PointerEvent<HTMLDivElement>)=>{
  const g=gesture.current;if(!g||g.id!==e.pointerId)return;
  if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;
  g.active=true;e.preventDefault();
  const rect={left:Math.min(g.x,e.clientX),top:Math.min(g.y,e.clientY),right:Math.max(g.x,e.clientX),bottom:Math.max(g.y,e.clientY)};
  setBox({left:rect.left,top:rect.top,width:rect.right-rect.left,height:rect.bottom-rect.top});
  const keys=new Set(g.base);
  root.current?.querySelectorAll<HTMLElement>('[data-card][data-key]').forEach(el=>{const r=el.getBoundingClientRect();if(r.left<rect.right&&r.right>rect.left&&r.top<rect.bottom&&r.bottom>rect.top)keys.add(el.dataset.key!);});
  onSelection([...keys]);
 };
 return <div ref={root} data-selection-canvas="1" style={{minHeight:300,userSelect:box?"none":undefined}} onPointerDown={e=>{
  if(disabled||e.button!==0||e.pointerType==='touch'||(e.target as HTMLElement).closest('[data-card],button,a,input,textarea,select,[data-bulk-toolbar],[data-lane-heading],[data-noswipe]'))return;
  gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,base:e.ctrlKey||e.metaKey?new Set(selection):new Set(),active:false};
  e.currentTarget.setPointerCapture(e.pointerId);
 }} onPointerMove={update} onPointerUp={e=>{const g=gesture.current;if(!g)return;update(e);if(!g.active&&!e.ctrlKey&&!e.metaKey)onSelection([]);finish();if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}} onPointerCancel={finish} onLostPointerCapture={finish}>
  {children}
  {box&&<div aria-hidden="true" style={{position:'fixed',...box,pointerEvents:'none',zIndex:300,border:'1px solid #6366f1',background:'rgba(99,102,241,.12)',borderRadius:3}}/>}
 </div>;
}
