'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import ApprovedArrow from './ApprovedArrow';
import {usePathname} from 'next/navigation';
import './InvestmentPopup.css';

// Owner document (16 Dec 2026) pop-up rules: at most two pop-ups per visit; none for 30 days
// once two have been closed. The first (seasonal offer) shows after 20 seconds or halfway
// down the page, whichever comes first. The second is the mortgage test.
// Close with the X, a click outside, or the Esc key.
const VISIT_COUNT='landshop:popup-visit-count:v2';
const CLOSED_COUNT='landshop:popup-closed-count:v2';
const PAUSED_UNTIL='landshop:popup-paused-until:v2';
const DAY=24*60*60*1000;
const quiet=['/contact','/loan-calculator','/newsletter'];
const read=(store:Storage,key:string)=>{try{return Number(store.getItem(key))||0}catch{return 0}};
const write=(store:Storage,key:string,value:number)=>{try{store.setItem(key,String(value))}catch{}};

/** Seasonal offer from the owner document. Change the words here when the season or offer changes. */
export const seasonalOffer={
 eyebrow:'CHRISTMAS OFFER',
 headline:'This Christmas, take the first step home.',
 offer:'1% down',
 project:'Famous Gardens',
 until:'31 December 2026'
};
type Variant='seasonal'|'mortgage';
type View='intro'|'survey'|'call'|'thanks';
const goals=['Buy land','Buy a house','Own a shared slot','Get a mortgage'];
const budgets=['Under ₦100,000 a month','₦100,000 to ₦300,000','₦300,000 to ₦600,000','Above ₦600,000'];
const timelines=['Now','In 3 months','In 6 months','Next year'];

export default function InvestmentPopup(){
 const pathname=usePathname()||'/';
 const [variant,setVariant]=useState<Variant|null>(null);
 const [view,setView]=useState<View>('intro');
 const [answers,setAnswers]=useState({goal:'',budget:'',timeline:''});
 const [status,setStatus]=useState<'idle'|'sending'|'error'>('idle'),[feedback,setFeedback]=useState('');
 const lastFocus=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  if(variant)return;
  if(quiet.some(p=>pathname===p||pathname.startsWith(p+'/')))return;
  if(read(localStorage,PAUSED_UNTIL)>Date.now())return;
  const shown=read(sessionStorage,VISIT_COUNT);
  if(shown>=2)return;
  let done=false;
  const show=()=>{
   if(done||document.hidden)return;
   if(document.querySelector('[role="dialog"][aria-modal="true"],dialog[open]'))return;
   const focused=document.activeElement;
   if(focused instanceof HTMLElement&&focused.matches('input,textarea,select,[contenteditable="true"]'))return;
   done=true;
   write(sessionStorage,VISIT_COUNT,read(sessionStorage,VISIT_COUNT)+1);
   lastFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
   setView('intro');setStatus('idle');setFeedback('');
   setVariant(shown===0?'seasonal':'mortgage');
  };
  // Smooth round (18 Dec 2026): the pop-up locks the page, so it never opens in the middle of a scroll
  // (that felt like the site freezing). It waits until the visitor has stopped scrolling for a moment.
  let lastScroll=0,wanted=false,idle:ReturnType<typeof setTimeout>|undefined;
  const IDLE=1200;
  const showWhenStill=()=>{
   wanted=true;clearTimeout(idle);
   const wait=IDLE-(Date.now()-lastScroll);
   if(wait<=0)show();else idle=setTimeout(showWhenStill,wait);
  };
  const timer=window.setTimeout(showWhenStill,shown===0?20_000:25_000);
  const onScroll=()=>{
   lastScroll=Date.now();
   if(wanted){clearTimeout(idle);idle=setTimeout(showWhenStill,IDLE);return}
   if(shown!==0)return;
   const half=(document.documentElement.scrollHeight-window.innerHeight)/2;
   if(half>200&&window.scrollY>=half)showWhenStill();
  };
  window.addEventListener('scroll',onScroll,{passive:true});
  return()=>{done=true;window.clearTimeout(timer);clearTimeout(idle);window.removeEventListener('scroll',onScroll)};
 },[variant,pathname]);
 const close=()=>{
  setVariant(null);
  const closed=read(localStorage,CLOSED_COUNT)+1;
  if(closed>=2){write(localStorage,PAUSED_UNTIL,Date.now()+30*DAY);write(localStorage,CLOSED_COUNT,0)}
  else write(localStorage,CLOSED_COUNT,closed);
 };
 useEffect(()=>{
  if(!variant)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')close()};
  window.addEventListener('keydown',onKey);
  const priorOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  document.getElementById('ls-investment-close')?.focus();
  return()=>{window.removeEventListener('keydown',onKey);document.body.style.overflow=priorOverflow;lastFocus.current?.focus()};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[variant]);
 async function send(event:FormEvent<HTMLFormElement>,kind:'call'|'survey'){
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const name=String(form.get('full_name')||'').trim(),phone=String(form.get('phone')||'').trim(),email=String(form.get('email')||'').trim();
  if(name.length<2){setStatus('error');setFeedback('Please enter your name.');return}
  if(phone.replace(/\D/g,'').length<7){setStatus('error');setFeedback('Please enter a phone number we can call.');return}
  if(!/^\S+@\S+\.\S+$/.test(email)){setStatus('error');setFeedback('Please enter a valid email address.');return}
  const message=kind==='call'
   ?'Please call me back about the '+seasonalOffer.project+' offer ('+seasonalOffer.offer+' until '+seasonalOffer.until+').'
   :'1-minute survey. Goal: '+(answers.goal||'not given')+'. Budget: '+(answers.budget||'not given')+'. Timeline: '+(answers.timeline||'not given')+'.';
  setStatus('sending');setFeedback('');
  try{
   const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
    body:JSON.stringify({full_name:name,email,phone,topic:'Other',message,consent:form.get('consent')==='on'})});
   const result=await response.json().catch(()=>({}));
   if(!response.ok||!result.ok)throw new Error(typeof result.message==='string'?result.message:'We could not send your details. Please try again.');
   setStatus('idle');setView('thanks');
  }catch(error){setStatus('error');setFeedback(error instanceof Error?error.message:'We could not send your details. Please try again.')}
 }
 if(!variant)return null;
 const contactFields=(kind:'call'|'survey')=><form className="ls-pop-form" onSubmit={event=>void send(event,kind)} noValidate>
  <label><span>Full name</span><input name="full_name" autoComplete="name" required placeholder="Your name"/></label>
  <label><span>Phone number</span><input name="phone" type="tel" autoComplete="tel" required placeholder="080 0000 0000"/></label>
  <label className="ls-pop-wide"><span>Email</span><input name="email" type="email" autoComplete="email" required placeholder="you@example.com"/></label>
  <label className="ls-pop-consent ls-pop-wide"><input type="checkbox" name="consent" required/> <span>Landshop may contact me about this request.</span></label>
  <button type="submit" className="ls-pop-primary ls-pop-wide" disabled={status==='sending'}>{status==='sending'?'Sending…':kind==='call'?'Request my call':'Send my answers'} <ApprovedArrow/></button>
  <p className="ls-pop-feedback ls-pop-wide" role="status" aria-live="polite">{feedback}</p>
 </form>;
 const seasonal=variant==='seasonal';
 return <div className="ls-investment-overlay" onMouseDown={event=>{if(event.target===event.currentTarget)close()}} role="presentation">
  <section className={'ls-investment-popup ls-pop-'+variant} role="dialog" aria-modal="true" aria-labelledby="ls-investment-heading">
   <button id="ls-investment-close" type="button" className="ls-investment-close" aria-label="Close" onClick={close}>×</button>
   <div className="ls-investment-photo" role="img" aria-label={seasonal?'Completed homes at Famous Gardens':'A Landshop family home'}>
    {seasonal&&<span className="ls-pop-sparkles" aria-hidden="true"><i/><i/><i/><i/><i/><i/></span>}
    {seasonal?<span className="ls-pop-badge"><strong>{seasonalOffer.offer}</strong><small>until {seasonalOffer.until}</small></span>
     :<span className="ls-pop-badge"><strong>1 minute</strong><small>to know your monthly payment</small></span>}
   </div>
   <div className="ls-investment-content">
    {view==='intro'&&(seasonal?<>
     <span className="ls-investment-eyebrow">{seasonalOffer.eyebrow}</span>
     <h2 id="ls-investment-heading">{seasonalOffer.headline}</h2>
     <p><strong>{seasonalOffer.offer}</strong> on <strong>{seasonalOffer.project}</strong> until {seasonalOffer.until}.</p>
     <div className="ls-pop-actions"><button type="button" className="ls-pop-primary" onClick={()=>setView('survey')}>Take the 1-minute survey <ApprovedArrow/></button><button type="button" className="ls-pop-secondary" onClick={()=>setView('call')}>Request a call</button></div>
    </>:<>
     <span className="ls-investment-eyebrow">MORTGAGE TEST</span>
     <h2 id="ls-investment-heading">Can you own a home?</h2>
     <p>Take your mortgage test now. Enter the home price, your age and your monthly income to see what you could pay.</p>
     <div className="ls-pop-actions"><Link href="/loan-calculator" onClick={()=>setVariant(null)} className="ls-pop-primary ls-investment-action">Take the test <ApprovedArrow/></Link></div>
    </>)}
    {view==='survey'&&<>
     <span className="ls-investment-eyebrow">1-MINUTE SURVEY</span>
     <h2 id="ls-investment-heading">Tell us what home you want.</h2>
     {([['goal','What would you like to do?',goals],['budget','What can you pay each month?',budgets],['timeline','When do you want to start?',timelines]] as const).map(([key,question,options])=><fieldset key={key} className="ls-pop-question"><legend>{question}</legend><div>{options.map(option=><button type="button" key={option} aria-pressed={answers[key]===option} className={answers[key]===option?'on':''} onClick={()=>setAnswers(a=>({...a,[key]:option}))}>{option}</button>)}</div></fieldset>)}
     {contactFields('survey')}
    </>}
    {view==='call'&&<>
     <span className="ls-investment-eyebrow">REQUEST A CALL</span>
     <h2 id="ls-investment-heading">We will call you back.</h2>
     <p>Leave your details and our team will call you about {seasonalOffer.project}.</p>
     {contactFields('call')}
    </>}
    {view==='thanks'&&<div className="ls-pop-thanks">
     <span className="ls-pop-check" aria-hidden="true">✓</span>
     <h2 id="ls-investment-heading">Thank you.</h2>
     <p>We&apos;ll call you within one working day.</p>
     <button type="button" className="ls-pop-primary" onClick={()=>setVariant(null)}>Close</button>
    </div>}
   </div>
  </section>
 </div>;
}
