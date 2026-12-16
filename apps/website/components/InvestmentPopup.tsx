'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import ApprovedArrow from './ApprovedArrow';
import {usePathname} from 'next/navigation';
import './InvestmentPopup.css';

// Owner document (16 Dec 2026): at most two pop-ups per visit; none for 30 days once two
// have been closed. The first shows after 20 seconds or halfway down the homepage,
// whichever comes first. The second can show on a product or project page.
const VISIT_COUNT='landshop:popup-visit-count:v2';
const CLOSED_COUNT='landshop:popup-closed-count:v2';
const PAUSED_UNTIL='landshop:popup-paused-until:v2';
const DAY=24*60*60*1000;
const productOrProject=(path:string)=>['/develop','/incubate','/grow','/projects/'].some(p=>path===p||path.startsWith(p.endsWith('/')?p:p+'/'));
const read=(store:Storage,key:string)=>{try{return Number(store.getItem(key))||0}catch{return 0}};
const write=(store:Storage,key:string,value:number)=>{try{store.setItem(key,String(value))}catch{}};

export default function InvestmentPopup(){
 const pathname=usePathname()||'/';
 const [open,setOpen]=useState(false);
 const lastFocus=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  if(open)return;
  if(read(localStorage,PAUSED_UNTIL)>Date.now())return;
  const shown=read(sessionStorage,VISIT_COUNT);
  if(shown>=2)return;
  const eligible=shown===0?pathname==='/':productOrProject(pathname);
  if(!eligible)return;
  let done=false;
  const show=()=>{
   if(done||document.hidden)return;
   if(document.querySelector('[role="dialog"],[aria-modal="true"]'))return;
   const focused=document.activeElement;
   if(focused instanceof HTMLElement&&focused.matches('input,textarea,select,[contenteditable="true"]'))return;
   done=true;
   write(sessionStorage,VISIT_COUNT,read(sessionStorage,VISIT_COUNT)+1);
   lastFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
   setOpen(true);
  };
  const timer=window.setTimeout(show,shown===0?20_000:12_000);
  const onScroll=()=>{
   if(pathname!=='/')return;
   const half=(document.documentElement.scrollHeight-window.innerHeight)/2;
   if(window.scrollY>=half)show();
  };
  window.addEventListener('scroll',onScroll,{passive:true});
  return()=>{done=true;window.clearTimeout(timer);window.removeEventListener('scroll',onScroll)};
 },[open,pathname]);
 const close=()=>{
  setOpen(false);
  const closed=read(localStorage,CLOSED_COUNT)+1;
  if(closed>=2){write(localStorage,PAUSED_UNTIL,Date.now()+30*DAY);write(localStorage,CLOSED_COUNT,0)}
  else write(localStorage,CLOSED_COUNT,closed);
 };
 useEffect(()=>{
  if(!open)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')close()};
  window.addEventListener('keydown',onKey);
  const priorOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  const closeButton=document.getElementById('ls-investment-close');
  closeButton?.focus();
  return()=>{window.removeEventListener('keydown',onKey);document.body.style.overflow=priorOverflow;lastFocus.current?.focus()};
 },[open]);
 if(!open)return null;
 return <div className="ls-investment-overlay" onMouseDown={event=>{if(event.target===event.currentTarget)close()}} role="presentation">
  <section className="ls-investment-popup" role="dialog" aria-modal="true" aria-labelledby="ls-investment-heading" aria-describedby="ls-investment-description">
   <button id="ls-investment-close" type="button" className="ls-investment-close" aria-label="Close" onClick={close}>×</button>
   <div className="ls-investment-photo" role="img" aria-label="Landshop Nigerian residential estate"/>
   <div className="ls-investment-content">
    <span className="ls-investment-eyebrow">MORTGAGE TEST</span>
    <h2 id="ls-investment-heading">Can you own a home?</h2>
    <p id="ls-investment-description">Take your mortgage test now.</p>
    <Link href="/loan-calculator" onClick={()=>setOpen(false)} className="ls-investment-action">Take the test <ApprovedArrow/></Link>
   </div>
  </section>
 </div>;
}
