'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {teamMembers as builtIn,type TeamMember} from '../lib/team';
import {socialIconPaths} from './SocialLinks';
import ApprovedArrow from './ApprovedArrow';

const label:Record<string,string>={linkedin:'LinkedIn',x:'X',instagram:'Instagram',facebook:'Facebook',tiktok:'TikTok',pinterest:'Pinterest'};

function Portrait({member,large}:{member:TeamMember;large?:boolean}){
 if(member.photo)return <img src={member.photo} alt={member.name+', '+member.role} loading={large?'eager':'lazy'} decoding="async"/>;
 return <div className="r8-portrait-empty" role="img" aria-label={'Photo of the '+member.role+' coming soon'}>
  <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="23" r="12" fill="currentColor"/><path d="M9 60c1.5-14 11-22 23-22s21.5 8 23 22z" fill="currentColor"/></svg>
 </div>;
}

/**
 * Owner round 8 (17 Dec 2026): compact team cards (photo, Name, Position) with a
 * "View More" button over the photo, and a profile pop-up with Bio and Connect.
 * Team members come from the admin CMS; until it has any, the built-in placeholders show.
 */
export default function TeamCarousel({title='Our team',kicker='LEADERSHIP'}:{title?:string;kicker?:string}){
 const track=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLElement|null>(null);
 const [members,setMembers]=useState<TeamMember[]>(builtIn);
 const [paused,setPaused]=useState(false),[open,setOpen]=useState<number|null>(null),[active,setActive]=useState(0);
 useEffect(()=>{let live=true;fetch('/api/site-team').then(r=>r.ok?r.json():[]).then((rows:unknown)=>{
  if(live&&Array.isArray(rows)&&rows.length)setMembers(rows as TeamMember[]);
 }).catch(()=>{});return()=>{live=false}},[]);
 const step=useCallback((dir:number)=>{
  const el=track.current;if(!el)return;
  const card=el.querySelector<HTMLElement>('.r8-team-card');const w=(card?.offsetWidth||300)+20;
  const atEnd=el.scrollLeft+el.clientWidth>=el.scrollWidth-8;
  if(dir>0&&atEnd)el.scrollTo({left:0,behavior:'smooth'});
  else if(dir<0&&el.scrollLeft<=4)el.scrollTo({left:el.scrollWidth,behavior:'smooth'});
  else el.scrollBy({left:dir*w,behavior:'smooth'});
 },[]);
 useEffect(()=>{
  if(paused||open!==null)return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const timer=window.setInterval(()=>step(1),4200);
  return()=>window.clearInterval(timer);
 },[paused,open,step]);
 useEffect(()=>{
  const el=track.current;if(!el)return;
  const onScroll=()=>{const card=el.querySelector<HTMLElement>('.r8-team-card');const w=(card?.offsetWidth||300)+20;setActive(Math.round(el.scrollLeft/w))};
  el.addEventListener('scroll',onScroll,{passive:true});return()=>el.removeEventListener('scroll',onScroll);
 },[]);
 useEffect(()=>{
  const d=dialog.current;if(!d)return;
  if(open!==null&&!d.open){d.showModal();d.querySelector<HTMLElement>('.r8-team-close')?.focus()}
  if(open===null&&d.open)d.close();
 },[open]);
 const close=()=>{setOpen(null);window.setTimeout(()=>trigger.current?.focus(),0)};
 const member=open===null?null:members[open];
 const links=member?member.socials.filter(s=>s.url):[];
 return <section className="r4-team r8-team" id="about-team" aria-labelledby="r4-team-title">
  <div className="r3-wrap">
   <div className="r4-team-head">
    <div><p className="r3-kicker">{kicker}</p><h2 id="r4-team-title">{title}</h2><p>The people helping working families own a home.</p></div>
    <div className="r4-team-arrows"><button type="button" onClick={()=>step(-1)} aria-label="Previous team member"><ApprovedArrow direction="left"/></button><button type="button" onClick={()=>step(1)} aria-label="Next team member"><ApprovedArrow/></button></div>
   </div>
   <div className="r8-team-track" ref={track} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={()=>setPaused(false)} aria-label="Team members">
    {members.map((m,i)=><article className="r8-team-card" key={m.role+i}>
     <div className="r8-team-photo"><Portrait member={m}/>
      <button type="button" className="r8-team-more" onClick={e=>{trigger.current=e.currentTarget;setOpen(i)}} aria-haspopup="dialog" aria-label={'View more about '+(m.name==='Name to confirm'?'the '+m.role:m.name)}>View More <ApprovedArrow/></button>
     </div>
     <dl className="r8-team-body"><div><dt>Name:</dt><dd className="r8-team-name">{m.name}</dd></div><div><dt>Position:</dt><dd>{m.role}</dd></div></dl>
    </article>)}
   </div>
   <div className="r4-team-dots" aria-hidden="true">{members.map((m,i)=><span key={m.role+i} className={i===active?'on':''}/>)}</div>
  </div>
  <dialog ref={dialog} className="r8-team-dialog" onClose={()=>{if(open!==null)close()}} onClick={e=>{if(e.target===e.currentTarget)close()}} aria-labelledby="r8-team-dialog-name">
   {member&&<div className="r8-team-dialog-card">
    <button type="button" className="r8-team-close" onClick={close} aria-label="Close profile"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg></button>
    <div className="r8-team-dialog-photo"><Portrait member={member} large/></div>
    <div className="r8-team-dialog-text">
     <p className="r8-dl-row"><span>Name:</span><strong id="r8-team-dialog-name">{member.name}</strong></p>
     <p className="r8-dl-row r8-dl-role"><span>Position:</span>{member.role}</p>
     <hr/>
     <p className="r8-dl-label">Bio:</p><p className="r8-dl-bio">{member.bio}</p>
     <hr/>
     <div className="r8-dl-connect"><span>Connect:</span>
      <ul aria-label={'Profiles of '+member.name}>{member.socials.map(s=>{
       const icon=<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d={socialIconPaths[s.platform]}/></svg>;
       return <li key={s.platform}>{s.url
        ?<a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={member.name+' on '+label[s.platform]}>{icon}</a>
        :<span className="is-soon" role="img" aria-label={label[s.platform]+' profile coming soon'} title={label[s.platform]+' profile coming soon'}>{icon}</span>}</li>;
      })}</ul>
      {!links.length&&<small>Profiles coming soon</small>}
     </div>
    </div>
   </div>}
  </dialog>
 </section>;
}
