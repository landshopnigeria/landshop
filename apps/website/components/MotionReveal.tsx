'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';

/**
 * Owner round 4 (16 Dec 2026): the site felt "stagnant". Content below the first screen
 * fades and rises into place as it scrolls into view. Only elements that start off-screen
 * are hidden, so nothing is hidden without JavaScript, and reduced-motion users see no motion.
 * The header, slider and footer are never touched.
 */
const TARGETS=[
 'main section .r3-band-head','main section .lsap-head','main section .ls-sh-head','main section h2',
 '.r3-co-solutions>a','.r4-products>a','.r3-grid-3>article','.r3-grid-4>article','.r3-vm>article','.r4-timeline>li',
 '.r3-contact-cards>*','.ls-sh-cards>*','.ls-sh-solution-grid>*','.ls-sh-decide-list>*','.ls-sh-options>*','.ls-sh-steps>*',
 '.v22-insight-card','.lsap-promise-grid>*','.lsap-story-grid>*','.r3-co-photo','.r3-split>*','.ls-sh-form-card'
].join(',');
const CAROUSEL='[aria-roledescription="carousel"],.lsap-quote,.ls-sh-story,.r4-team';
const SKIP='header,footer,.hero,.ls-v23-hero,.r3-co-hero,.ls-sh-hero,[role="dialog"],dialog';
export default function MotionReveal(){
 const pathname=usePathname();
 useEffect(()=>{
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!('IntersectionObserver' in window))return;
  let observer:IntersectionObserver|null=null,cleanup=()=>{};
  const reveal=()=>document.querySelectorAll('.r4-reveal').forEach(el=>el.classList.add('r4-in'));
  const timer=window.setTimeout(()=>{
   const seen=new Set<Element>();
   const items=Array.from(document.querySelectorAll<HTMLElement>(TARGETS)).filter(el=>{
    if(seen.has(el)||el.closest(SKIP))return false;
    // Never move a carousel: a moving slide slips out from under the pointer and un-pauses it.
    if(el.matches(CAROUSEL)||el.querySelector(CAROUSEL))return false;
    for(const other of seen)if(other.contains(el))return false;
    seen.add(el);
    return el.getBoundingClientRect().top>window.innerHeight*.92;
   }).slice(0,240);
   observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('r4-in');observer?.unobserve(entry.target)}
   },{rootMargin:'0px 0px -8% 0px',threshold:.08});
   // Safety net: anything already scrolled past (fast scroll, anchor jump, print, full-page capture) shows at once.
   const sweep=()=>{for(const el of items)if(!el.classList.contains('r4-in')&&el.getBoundingClientRect().top<window.innerHeight)el.classList.add('r4-in')};
   window.addEventListener('scroll',sweep,{passive:true});window.addEventListener('beforeprint',reveal);
   cleanup=()=>{window.removeEventListener('scroll',sweep);window.removeEventListener('beforeprint',reveal)};
   for(const el of items){
    const index=el.parentElement?Array.prototype.indexOf.call(el.parentElement.children,el):0;
    el.style.setProperty('--r4-delay',Math.min(index,6)*80+'ms');
    el.classList.add('r4-reveal');observer.observe(el);
   }
  },60);
  return()=>{window.clearTimeout(timer);observer?.disconnect();cleanup();reveal()};
 },[pathname]);
 return null;
}
