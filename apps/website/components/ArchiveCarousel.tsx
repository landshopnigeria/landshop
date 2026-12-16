'use client';
import {useEffect,useState} from 'react';
import ApprovedArrow from './ApprovedArrow';
import {useCarouselPlayback} from './useCarouselPlayback';
import {defaultArchive,safeSiteMedia,youtubeId,type SiteMediaItem} from '../lib/site-media';

/** "From our archive" (owner round 7): three columns that slide on their own.
 * Photos, videos and YouTube links come from the admin CMS (Archive & partner logos). */
export default function ArchiveCarousel(){
 const [items,setItems]=useState<SiteMediaItem[]>(defaultArchive);
 const [perView,setPerView]=useState(3);
 const [start,setStart]=useState(0);
 const [open,setOpen]=useState<SiteMediaItem|null>(null);
 useEffect(()=>{let live=true;fetch('/api/site-media?collection=archive').then(r=>r.ok?r.json():[]).then((rows:unknown)=>{
  if(live&&Array.isArray(rows)){const ok=rows.filter(safeSiteMedia);if(ok.length)setItems(ok)}}).catch(()=>{});return()=>{live=false}},[]);
 useEffect(()=>{const fit=()=>setPerView(window.innerWidth<=640?1:window.innerWidth<=1024?2:3);fit();window.addEventListener('resize',fit);return()=>window.removeEventListener('resize',fit)},[]);
 const pages=Math.max(1,items.length-perView+1);
 const go=(n:number)=>setStart(((n%pages)+pages)%pages);
 const {handlers}=useCarouselPlayback({count:pages,onAdvance:()=>setStart(s=>(s+1)%pages),delay:4200,disabled:Boolean(open)});
 useEffect(()=>{if(start>=pages)setStart(0)},[pages,start]);
 useEffect(()=>{if(!open)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(null)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[open]);
 return <div className="r7-archive" aria-roledescription="carousel" aria-label="From our archive" {...handlers}>
  <div className="r7-archive-viewport">
   <div className="r7-archive-track" style={{transform:`translateX(-${start*(100/perView)}%)`}}>
    {items.map((item,i)=><figure className="r7-archive-item" key={item.id} style={{flexBasis:`${100/perView}%`}} aria-roledescription="slide" aria-label={`${i+1} of ${items.length}`} aria-hidden={i<start||i>=start+perView}>
     <Media item={item} onOpen={()=>setOpen(item)} hidden={i<start||i>=start+perView}/>
     {item.caption&&<figcaption>{item.caption}</figcaption>}
    </figure>)}
   </div>
  </div>
  {pages>1&&<div className="r7-archive-controls">
   <button type="button" className="r7-archive-btn" onClick={()=>go(start-1)} aria-label="Previous"><ApprovedArrow direction="left"/></button>
   <div className="r7-archive-dots">{Array.from({length:pages},(_,i)=><button type="button" key={i} className={i===start?'on':''} onClick={()=>go(i)} aria-label={`Show item ${i+1}`} aria-current={i===start}/>)}</div>
   <button type="button" className="r7-archive-btn" onClick={()=>go(start+1)} aria-label="Next"><ApprovedArrow/></button>
  </div>}
  {open&&<div className="r7-archive-modal" role="dialog" aria-modal="true" aria-label={open.caption||'Archive video'} onClick={()=>setOpen(null)}>
   <div className="r7-archive-modal-box" onClick={e=>e.stopPropagation()}>
    <button type="button" className="r7-archive-close" onClick={()=>setOpen(null)} aria-label="Close" autoFocus>×</button>
    {open.kind==='youtube'
     ?<iframe src={`https://www.youtube-nocookie.com/embed/${youtubeId(open.url)}?autoplay=1&rel=0`} title={open.caption||'Landshop archive video'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
     :open.kind==='video'?<video src={open.url} controls autoPlay playsInline/>
     :<img src={open.url} alt={open.caption}/>}
    {open.caption&&<p>{open.caption}</p>}
   </div>
  </div>}
 </div>;
}

function Media({item,onOpen,hidden}:{item:SiteMediaItem;onOpen:()=>void;hidden:boolean}){
 const tab=hidden?-1:0;
 if(item.kind==='youtube'){const id=youtubeId(item.url);
  return <button type="button" className="r7-archive-media is-video" onClick={onOpen} tabIndex={tab} aria-label={'Watch: '+(item.caption||'archive video')}>
   <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async"/><Play/></button>}
 if(item.kind==='video')return <button type="button" className="r7-archive-media is-video" onClick={onOpen} tabIndex={tab} aria-label={'Watch: '+(item.caption||'archive video')}>
  <video src={item.url+'#t=0.5'} muted playsInline preload="metadata"/><Play/></button>;
 return <button type="button" className="r7-archive-media" onClick={onOpen} tabIndex={tab} aria-label={'View: '+(item.caption||'archive photo')}>
  <img src={item.url} alt={item.caption} loading="lazy" decoding="async"/></button>;
}
const Play=()=><span className="r7-archive-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span>;
