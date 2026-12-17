'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {customerDb,friendly} from './db';
import {PORTAL} from '../portal-types';
export const formSlug:Record<string,string>={develop_land:'develop-land',develop_house:'develop-house',beta_mortgage:'beta-mortgage',mortgage_xtra:'mortgage-xtra',inspection:'develop-inspection',incubate:'incubate-investment'};
/** Customer-side application actions: continue a draft, answer an information request, or cancel. */
export default function ApplicationActions({id,status,kind}:{id:string;status:string;kind:string}){
 const router=useRouter();
 const [mode,setMode]=useState<''|'cancel'|'respond'>(''),[text,setText]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[done,setDone]=useState('');
 const canCancel=['draft','submitted','review','info_required'].includes(status);
 const submit=async()=>{setBusy(true);setErr('');
  const db=customerDb();
  const {error}=mode==='cancel'?await db.rpc('landshop_cancel_my_application',{p_id:id,p_reason:text}):await db.rpc('landshop_respond_my_application',{p_id:id,p_answers:{customer_response:text},p_note:text});
  setBusy(false);if(error){setErr(friendly(error));return}
  setDone(mode==='cancel'?'Application cancelled.':'Thank you. Your reply was sent to Landshop and the application is back under review.');setMode('');setText('');router.refresh()};
 if(done)return <p className="cp-ok-line" role="status">{done}</p>;
 return <div className="cp-app-actions">
  {status==='draft'&&<a className="cx-btn cx-btn-small" href={PORTAL+'/applications'+(formSlug[kind]?'/'+formSlug[kind]:'')}>Continue application</a>}
  {status==='info_required'&&mode!=='respond'&&<button type="button" className="cx-btn cx-btn-small" onClick={()=>{setMode('respond');setErr('')}}>Reply with the information</button>}
  {canCancel&&mode!=='cancel'&&<button type="button" className="cx-btn cx-btn-small cx-btn-ghost" onClick={()=>{setMode('cancel');setErr('')}}>Cancel application</button>}
  {mode&&<div className="cp-inline-form">
   <label>{mode==='cancel'?'Why are you cancelling? (optional)':'Your reply to Landshop'}<textarea rows={3} value={text} maxLength={2000} onChange={e=>setText(e.target.value)} required={mode==='respond'}/></label>
   {mode==='respond'&&<small className="cx-muted">To send a file, upload it under My Documents, then mention it here.</small>}
   {err&&<p className="cp-error" role="alert">{err}</p>}
   <div className="cp-actions-row"><button type="button" className="cx-btn cx-btn-ghost cx-btn-small" onClick={()=>{setMode('');setText('')}}>Back</button>
    <button type="button" className={'cx-btn cx-btn-small'+(mode==='cancel'?' cp-danger':'')} disabled={busy||(mode==='respond'&&text.trim().length<5)} onClick={submit}>{busy?'Sending…':mode==='cancel'?'Confirm cancellation':'Send reply'}</button></div>
  </div>}
 </div>;
}
