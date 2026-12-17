'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
/**
 * Speed round (17 Dec 2026): the About timeline glow, the partner logo strips and the product
 * marquee animate forever. Off screen they still cost the phone work on every frame, which
 * made scrolling feel heavy. This pauses them while they are out of view and resumes them
 * the moment they come back. Nothing changes in how they look.
 */
const SELECTOR='.r4-timeline,.ls-sh-partner-track,.r7-partner-track,.lsap-product-track,.ls-investment-photo';
export default function AnimationGate(){
 const pathname=usePathname();
 useEffect(()=>{
  if(!('IntersectionObserver' in window))return;
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)entry.target.classList.toggle('ls-anim-off',!entry.isIntersecting);
  },{rootMargin:'120px 0px'});
  const watch=()=>document.querySelectorAll(SELECTOR).forEach(el=>observer.observe(el));
  const timer=window.setTimeout(watch,80);
  return()=>{window.clearTimeout(timer);observer.disconnect()};
 },[pathname]);
 return null;
}
