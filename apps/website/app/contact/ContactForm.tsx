'use client';
import ApprovedArrow from '../../components/ApprovedArrow';

import BrandedSelect from '../../components/BrandedSelect';
import {nigerianStates} from '../../lib/social-housing';

import {useState,type FormEvent} from 'react';
// Owner document (16 Dec 2026): the Contact Us form carries the realtor
// network fields and the Join the network button. Page design is unchanged.
const ROLES=['Realtor or agent','Developer','Landowner','Bank or finance','Corporate or cooperative','Other'] as const;
type Status='idle'|'sending'|'success'|'error';
export default function ContactForm(){
 const [status,setStatus]=useState<Status>('idle');
 const [feedback,setFeedback]=useState('');
 const [role,setRole]=useState('');
 const [state,setState]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(status==='sending')return;
  const form=event.currentTarget;
  const data=new FormData(form);
  const more=String(data.get('more')||'').trim();
  const summary='Realtor network sign-up. What they do: '+String(data.get('role')||'')+'. State: '+String(data.get('state')||'')+'.'+(more?' More: '+more:'');
  const payload={
   full_name:String(data.get('full_name')||'').trim(),
   email:String(data.get('email')||'').trim(),
   phone:String(data.get('phone')||'').trim(),
   topic:'Other',
   message:summary.slice(0,2990),
   consent:data.get('consent')==='yes',
   website:String(data.get('website')||'')
  };
  setStatus('sending');setFeedback('');
  try{
   const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
   const result=await response.json();
   if(!response.ok||!result.ok)throw new Error(typeof result.message==='string'?result.message:'We could not send your details. Please try again.');
   setStatus('success');setFeedback('Thank you. Our partnerships team will contact you within 2 working days.');
   form.reset();setRole('');setState('');
  }catch(error){setStatus('error');setFeedback(error instanceof Error?error.message:'We could not send your details. Please try again.');}
 }
 return <form className="contact-enquiry-form" onSubmit={submit} aria-label="Join the Landshop network">
  <div className="contact-enquiry-fields">
   <label className="contact-wide">Full name <span aria-hidden="true">*</span><input name="full_name" type="text" autoComplete="name" minLength={2} maxLength={120} required placeholder="Your full name"/></label>
   <label>Phone number <span aria-hidden="true">*</span><input name="phone" type="tel" autoComplete="tel" minLength={7} maxLength={30} required placeholder="+234…"/></label>
   <label>Email <span aria-hidden="true">*</span><input name="email" type="email" autoComplete="email" maxLength={254} required placeholder="you@example.com"/></label>
   <label>What do you do? <span aria-hidden="true">*</span><BrandedSelect name="role" required value={role} onChange={e=>setRole(e.target.value)}><option value="" disabled>Choose one</option>{ROLES.map(r=><option key={r} value={r}>{r}</option>)}</BrandedSelect></label>
   <label>State <span aria-hidden="true">*</span><BrandedSelect name="state" required value={state} onChange={e=>setState(e.target.value)}><option value="" disabled>Choose a state</option>{nigerianStates.map(s=><option key={s} value={s}>{s}</option>)}</BrandedSelect></label>
   <label className="contact-wide">Tell us more (optional)<textarea name="more" rows={5} maxLength={2400} placeholder="Tell us who you are and what you do."/></label>
   <div className="contact-hidden-field" aria-hidden="true"><label>Website<input name="website" type="text" tabIndex={-1} autoComplete="off"/></label></div>
  </div>
  <label className="contact-enquiry-consent"><input type="checkbox" name="consent" value="yes" required/><span>I agree to Landshop using the details I provide to contact me about the network.</span></label>
  <div className="contact-enquiry-actions"><button className="content-cta" disabled={status==='sending'} type="submit">{status==='sending'?'Sending…':'Join the network'} <ApprovedArrow /></button></div>
  {feedback&&<p role={status==='error'?'alert':'status'} className={'contact-enquiry-feedback '+status}>{feedback}</p>}
 </form>;
}
