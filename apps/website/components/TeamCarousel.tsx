'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {teamMembers,type TeamMember} from '../lib/team';
import {socialIconPaths} from './SocialLinks';
import ApprovedArrow from './ApprovedArrow';

const label:Record<string,string>={linkedin:'LinkedIn',x:'X',instagram:'Instagram',facebook:'Facebook',tiktok:'TikTok',pinterest:'Pinterest'};

function Portrait({member,large}:{member:TeamMember;large?:boolean}){
 if(member.photo)return <img src={member.photo} alt={member.name+', '+member.role} loading={large?'eager':'lazy'} decoding="async"/>;
 return <div className="r4-portrait-empty" role="img" aria-label={'Photo of the '+member.role+' coming soon'}>
  <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="24" r="12" fill="currentColor"/><path d="M10 58c2-13 11-20 22-20s20 7 22 20z" fill="currentColor"/></svg>
  <small>Photo coming soon</small>
 </div>;
}
function Socials({member}:{member:TeamMember}){
 return <ul className="r4-team-socials" aria-label={member.role+' on social media'}>{member.socials.map(s=>{
  const icon=<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor"><path d={socialIconPaths[s.platform]}/></svg>;
  return <li key={s.platform}>{s.url
   ?<a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={member.name+' on '+label[s.platform]}>{icon}</a>
   :<span role="img" aria-label={label[s.platform]+' profile coming soon'} title={label[s.platform]+' profile coming soon'}>{icon}</span>}</li>;
 })}</ul>;
}

/** Owner round 4: an auto-sliding carousel of team cards; each photo opens a pop-up with the full photo, bio and socials. */
export default function TeamCarousel({title='Our team',kicker='OUR TEAM'}:{title?:string;kicker?:string}){
 const track=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null);
 const [paused,setPaused]=useState(false),[open,setOpen]=useState<number|null>(null),[active,setActive]=useState(0);
 const step=useCallback((dir:number)=>{
  const el=track.current;if(!el)return;
  const card=el.querySelector<HTMLElement>('.r4-team-card');const w=(card?.offsetWidth||300)+20;
  const atEnd=el.scrollLeft+el.clientWidth>=el.scrollWidth-8;
  if(dir>0&&atEnd)el.scrollTo({left:0,behavior:'smooth'});
  else if(dir<0&&el.scrollLeft<=4)el.scrollTo({left:el.scrollWidth,behavior:'smooth'});
  else el.scrollBy({left:dir*w,behavior:'smooth'});
 },[]);
 useEffect(()=>{
  if(paused||open!==null)return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const timer=window.setInterval(()=>step(1),3800);
  return()=>window.clearInterval(timer);
 },[paused,open,step]);
 useEffect(()=>{
  const el=track.current;if(!el)return;
  const onScroll=()=>{const card=el.querySelector<HTMLElement>('.r4-team-card');const w=(card?.offsetWidth||300)+20;setActive(Math.round(el.scrollLeft/w))};
  el.addEventListener('scroll',onScroll,{passive:true});return()=>el.removeEventListener('scroll',onScroll);
 },[]);
 useEffect(()=>{
  const d=dialog.current;if(!d)return;
  if(open!==null&&!d.open)d.showModal();
  if(open===null&&d.open)d.close();
 },[open]);
 const member=open===null?null:teamMembers[open];
 return <section className="r4-team" id="about-team" aria-labelledby="r4-team-title">
  <div className="r3-wrap">
   <div className="r4-team-head">
    <div><p className="r3-kicker">{kicker}</p><h2 id="r4-team-title">{title}</h2><p>The people helping working families own a home. Select a photo to read more.</p></div>
    <div className="r4-team-arrows"><button type="button" onClick={()=>step(-1)} aria-label="Previous team member"><ApprovedArrow direction="left"/></button><button type="button" onClick={()=>step(1)} aria-label="Next team member"><ApprovedArrow/></button></div>
   </div>
   <div className="r4-team-track" ref={track} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={()=>setPaused(false)} tabIndex={0} aria-label="Team members, scroll sideways">
    {teamMembers.map((m,i)=><article className="r4-team-card" key={m.role}>
     <button type="button" className="r4-team-photo" onClick={()=>setOpen(i)} aria-label={'Open the profile of the '+m.role}><Portrait member={m}/><span className="r4-team-view">View profile</span></button>
     <div className="r4-team-body"><h3>{m.name}</h3><p className="r4-team-role">{m.role}</p><p className="r4-team-bio">{m.bio}</p><Socials member={m}/></div>
    </article>)}
   </div>
   <div className="r4-team-dots" aria-hidden="true">{teamMembers.map((m,i)=><span key={m.role} className={i===active?'on':''}/>)}</div>
  </div>
  <dialog ref={dialog} className="r4-team-dialog" onClose={()=>setOpen(null)} onClick={e=>{if(e.target===e.currentTarget)setOpen(null)}} aria-labelledby="r4-team-dialog-title">
   {member&&<div className="r4-team-dialog-card">
    <button type="button" className="r4-team-close" onClick={()=>setOpen(null)} aria-label="Close profile">×</button>
    <div className="r4-team-dialog-photo"><Portrait member={member} large/></div>
    <div className="r4-team-dialog-text"><p className="r3-kicker">{member.role}</p><h3 id="r4-team-dialog-title">{member.name}</h3><p>{member.bio}</p><Socials member={member}/></div>
   </div>}
  </dialog>
 </section>;
}
