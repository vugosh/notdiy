"use client";
import { useEffect, useId, useRef } from "react";
export default function Dialog({ title, onClose, children }: { title:string; onClose:()=>void; children:React.ReactNode }) {
  const panel=useRef<HTMLElement>(null);
  const heading=useId();
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    panel.current?.querySelector<HTMLElement>('button, input, textarea, select, a[href]')?.focus();
    return ()=>{document.body.style.overflow=overflow;previous?.focus();};
  },[]);
  return <div className="dialog-backdrop" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><section ref={panel} className="nd-card dialog-panel" role="dialog" aria-modal="true" aria-labelledby={heading} onKeyDown={e=>{
    if(e.key==="Escape"){e.preventDefault();onClose();}
    if(e.key==="Tab"){
      const controls=Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]')||[]);
      const first=controls[0],last=controls[controls.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    }
  }}><div className="dialog-heading"><h2 id={heading}>{title}</h2><button type="button" aria-label="Close dialog" onClick={onClose}>×</button></div>{children}</section></div>;
}
