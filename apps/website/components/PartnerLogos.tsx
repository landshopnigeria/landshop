'use client';
import {useEffect,useState} from 'react';
import {safeSiteMedia,type SiteMediaItem} from '../lib/site-media';

/** Partner logo band (owner round 7): small logos that drift slowly right to left on a white band.
 * No title and no links. Logos are added from the admin CMS (Archive & partner logos);
 * the band stays hidden until there is at least one logo. */
export default function PartnerLogos(){
 const [logos,setLogos]=useState<SiteMediaItem[]>([]);
 useEffect(()=>{let live=true;fetch('/api/site-media?collection=partner_logos').then(r=>r.ok?r.json():[]).then((rows:unknown)=>{
  if(live&&Array.isArray(rows))setLogos(rows.filter(safeSiteMedia).filter(r=>r.kind==='image'))}).catch(()=>{});return()=>{live=false}},[]);
 // Repeat the set so the row always fills the band and loops without a gap.
 const copies=logos.length?Math.max(2,Math.ceil(12/logos.length)):0;
 return <section className="ls-sh-partners r7-partners" aria-label="Our partners" hidden={!logos.length}>
  <div className="r7-partner-track" style={{animationDuration:`${Math.max(30,logos.length*copies*4)}s`}}>
   {[0,1].map(half=><div className="r7-partner-set" aria-hidden={half>0} key={half}>
    {Array.from({length:copies},(_,c)=>logos.map(l=><img key={l.id+'-'+c} src={l.url} alt={half===0&&c===0?l.caption:''} loading="lazy" decoding="async" draggable={false}/>))}
   </div>)}
  </div>
 </section>;
}
