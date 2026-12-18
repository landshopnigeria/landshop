'use client';
import NextLink from 'next/link';
import {useRouter} from 'next/navigation';
import {useRef,type ComponentProps} from 'react';

/**
 * Admin speed (18 Dec 2026). Next.js prefetches every link that scrolls into view; for these
 * signed-in, always-fresh pages each prefetch ran the full sign-in and permission checks on the server,
 * so opening one page fired 10 to 50 background requests and a real click queued behind them.
 * Links now load nothing until the person shows intent: pointing at, touching or tabbing to a link
 * loads that page in the background, so the click that follows opens it at once.
 */
type Props=ComponentProps<typeof NextLink>;
const recent=new Map<string,number>();
export default function IntentLink({href,prefetch,onMouseEnter,onTouchStart,onFocus,...rest}:Props){
 const router=useRouter();
 const lastTry=useRef(0);
 const url=typeof href==='string'?href:null;
 const warm=()=>{
  if(prefetch===false||!url||!url.startsWith('/')||url.startsWith('//'))return;
  const now=Date.now();
  // One background load per page every 25 seconds is plenty (the result is kept for 30 seconds).
  if(now-lastTry.current<25_000||now-(recent.get(url)||0)<25_000)return;
  lastTry.current=now;recent.set(url,now);
  try{router.prefetch(url,{kind:'full'} as never)}catch{/* a failed warm-up only means a normal click */}
 };
 return <NextLink {...rest} href={href} prefetch={false}
  onMouseEnter={event=>{warm();onMouseEnter?.(event)}}
  onTouchStart={event=>{warm();onTouchStart?.(event)}}
  onFocus={event=>{warm();onFocus?.(event)}}/>;
}
