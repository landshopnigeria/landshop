'use client';
import {useEffect,useRef,useState} from 'react';
import SiteIcon from './SiteIcon';

/**
 * Owner round 6 (16 Dec 2026): one scroll button with the approved long arrow, a little larger.
 * The arrow follows the visitor: scrolling up turns it up (click goes to the top),
 * scrolling down turns it down (click goes to the bottom). Hidden on the first screen until the visitor scrolls.
 */
export default function ScrollDirectionButton(){
 const [dir,setDir]=useState<'up'|'down'>('down'),[show,setShow]=useState(false);
 const [idle,setIdle]=useState(false);
 const last=useRef(0),frame=useRef(0),idleTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 useEffect(()=>{
  last.current=window.scrollY;
  const read=()=>{
   frame.current=0;
   const y=window.scrollY,max=document.documentElement.scrollHeight-window.innerHeight;
   setShow(max>400&&y>160);
   if(y>=max-24)setDir('up');
   else if(y<=24)setDir('down');
   else if(Math.abs(y-last.current)>6)setDir(y<last.current?'up':'down');
   last.current=y;
   // Phones: fade the button out shortly after scrolling stops, so it never sits on top of text.
   setIdle(false);clearTimeout(idleTimer.current);
   if(window.matchMedia('(max-width: 760px)').matches)idleTimer.current=setTimeout(()=>setIdle(true),1800);
  };
  const onScroll=()=>{if(!frame.current)frame.current=window.requestAnimationFrame(read)};
  window.addEventListener('scroll',onScroll,{passive:true});read();
  return()=>{clearTimeout(idleTimer.current);window.removeEventListener('scroll',onScroll);if(frame.current)window.cancelAnimationFrame(frame.current)};
 },[]);
 const go=()=>{
  const smooth=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({top:dir==='up'?0:document.documentElement.scrollHeight,behavior:smooth?'smooth':'auto'});
 };
 return <button type="button" className={'ls-scroll-dir'+(show&&!idle?' is-shown':'')+(dir==='up'?' is-up':' is-down')} onClick={go}
  aria-label={dir==='up'?'Scroll to the top':'Scroll to the bottom'} title={dir==='up'?'Back to top':'Go down'} tabIndex={show&&!idle?0:-1} aria-hidden={!show||idle}>
  <SiteIcon name="arrow" size={24}/>
 </button>;
}
