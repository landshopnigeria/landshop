'use client';
import {useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {customerDb,friendly} from './db';
import type {PortalData} from '../portal-types';
/** Edits the customer's own profile and current address through landshop_update_my_profile (audited server-side). */
export default function ProfileForm({user,address,correction}:{user:PortalData['user'];address:PortalData['address'];correction?:PortalData['corrections'][number]}){
 const locked=user.kyc==='approved'&&!correction;
 const router=useRouter();
 const [open,setOpen]=useState(!!correction),[busy,setBusy]=useState(false),[msg,setMsg]=useState<{ok:boolean;text:string}|null>(null);
 const [f,setF]=useState({full_name:user.fullName,phone:user.phone,date_of_birth:user.dob,gender:user.gender,nationality:user.nationality||'Nigerian',
  country:address?.country||'Nigeria',state:address?.state||'',lga:address?.lga||'',town:address?.town||'',village:address?.village||'',street:address?.street||''});
 const set=(k:keyof typeof f)=>(e:{target:{value:string}})=>setF({...f,[k]:e.target.value});
 const save=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setMsg(null);
  const {error}=await customerDb().rpc('landshop_update_my_profile',{p_full_name:f.full_name.trim(),p_phone:f.phone.trim(),p_date_of_birth:f.date_of_birth||null,p_gender:f.gender||null,p_nationality:f.nationality.trim()||null,
   p_country:f.country.trim()||null,p_state:f.state.trim()||null,p_lga:f.lga.trim()||null,p_town:f.town.trim()||null,p_village:f.village.trim()||null,p_street:f.street.trim()||null});
  setBusy(false);if(error){setMsg({ok:false,text:friendly(error)});return}
  setMsg({ok:true,text:'Your details were saved.'});setOpen(false);router.refresh()};
 if(!open)return <div className="cp-profile-summary">
  <dl className="cx-profile">{[['Full name',user.fullName],['Phone',user.phone||'Not added'],['Date of birth',user.dob||'Not added'],['Gender',user.gender||'Not added'],['Nationality',user.nationality||'Not added'],
   ['Address',address?[address.street,address.village,address.town,address.lga,address.state,address.country].filter(Boolean).join(', '):'Not added']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  {msg&&<p className={msg.ok?'cp-ok-line':'cp-error'} role="status">{msg.text}</p>}
  <button type="button" className="cx-btn cx-btn-small" onClick={()=>setOpen(true)}>{correction?'Correct my details':'Edit my details'}</button></div>;
 const field=(k:keyof typeof f,label:string,extra:Record<string,unknown>={})=><label key={k}>{label}<input value={f[k]} onChange={set(k)} {...extra}/></label>;
 return <form className="cp-form" onSubmit={save}>
  <fieldset><legend>Personal details</legend><div className="cp-form-grid">
   {correction&&<p className="cp-alert warn cp-wide"><b>Landshop has reopened your details for correction:</b> {correction.message}</p>}
   {field('full_name','Full name',{required:true,minLength:3,maxLength:120,autoComplete:'name',readOnly:locked})}
   {field('phone','Phone number',{required:true,inputMode:'tel',pattern:'^\\+?[0-9 ()-]{7,20}$',autoComplete:'tel',title:'Digits, spaces, brackets and + only'})}
   {field('date_of_birth','Date of birth',{readOnly:locked,type:'date',max:new Date(Date.now()-18*365.25*864e5).toISOString().slice(0,10)})}
   <label>Gender<select value={f.gender} onChange={set('gender')}><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option></select></label>
   {field('nationality','Nationality',{maxLength:60})}
  </div></fieldset>
  <fieldset><legend>Current address</legend><div className="cp-form-grid">
   {field('country','Country',{maxLength:60,autoComplete:'country-name'})}{field('state','State',{maxLength:60,autoComplete:'address-level1'})}{field('lga','Local government area',{maxLength:80})}
   {field('town','Town / city',{maxLength:80,autoComplete:'address-level2'})}{field('village','Village / community',{maxLength:80})}{field('street','Street address',{maxLength:200,autoComplete:'street-address'})}
  </div></fieldset>
  {msg&&!msg.ok&&<p className="cp-error" role="alert">{msg.text}</p>}
  {locked&&<p className="cx-muted">Your name and date of birth are locked because your identity is verified. If they are wrong, contact support and Landshop can reopen them for you.</p>}
  <p className="cx-muted">Your email address is changed under Account Security. Changes here are recorded for your protection.</p>
  <div className="cp-actions-row"><button type="button" className="cx-btn cx-btn-ghost" onClick={()=>{setOpen(false);setMsg(null)}}>Cancel</button><button type="submit" className="cx-btn" disabled={busy}>{busy?'Saving…':'Save changes'}</button></div>
 </form>;
}
