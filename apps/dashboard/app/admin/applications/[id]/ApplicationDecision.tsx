'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {adminBrowserClient} from '../../../../lib/admin-browser';
/**
 * Application engine decisions (owner directive 17 Dec 2026). Statuses: Submitted, Under review,
 * Additional information required, Approved, Rejected, Cancelled, Completed. Every change is written
 * to the permanent status history by the database, with the reviewer and reason.
 */
type Action={key:string;label:string;hint:string;tone:string;reason?:boolean;from:string[]};
const ACTIONS:Action[]=[
 {key:'review',label:'Start review',hint:'Customer is told their application is being reviewed.',tone:'ghost',from:['submitted','info_required']},
 {key:'info_needed',label:'Ask for more information',hint:'Customer is asked to add what is missing. Your reason is shown to them.',tone:'ghost',reason:true,from:['submitted','review']},
 {key:'approved',label:'Approve',hint:'Customer gets the approval email. Active reward rules create pending rewards for their upline.',tone:'green',from:['submitted','review','info_required']},
 {key:'rejected',label:'Decline',hint:'Customer gets a polite “not approved” message with your reason.',tone:'danger',reason:true,from:['submitted','review','info_required']},
 {key:'cancelled',label:'Cancel',hint:'Use when the customer or Landshop withdraws the application. Your reason is shown to the customer.',tone:'danger',reason:true,from:['submitted','review','info_required','approved']},
 {key:'completed',label:'Mark completed',hint:'Use when the approved product has been fully delivered.',tone:'green',from:['approved']}
];
const LEGACY=new Set(['review','info_needed','approved','rejected']);
export default function ApplicationDecision({id,status,platform=false,reviewers=[],assigned=null,canAssign=false}:{id:string;status:string;platform?:boolean;reviewers?:{user_id:string;full_name:string}[];assigned?:string|null;canAssign?:boolean}){
 const router=useRouter();
 const [choice,setChoice]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[who,setWho]=useState(assigned||'');
 if(status==='draft'||status==='withdrawn')return <p className="la-note">This application is a {status}. Decisions open once the customer submits it.</p>;
 const available=ACTIONS.filter(a=>a.from.includes(status)&&(platform||LEGACY.has(a.key)));
 const picked=ACTIONS.find(a=>a.key===choice);
 async function confirm(){
  if(!picked)return;
  if(picked.reason&&note.trim().length<10){setMessage('Give the customer a reason of at least 10 characters.');return}
  setBusy(true);setMessage('');
  try{const {error}=await adminBrowserClient().rpc('landshop_admin_application_decision',{p_id:id,p_decision:picked.key,p_note:note.trim()||null});
   if(error)throw Error(/Permission required|Management/.test(error.message)?'Your account cannot decide applications. Ask an owner for the “decide applications” permission.':error.message);
   setMessage('Saved. '+picked.hint);setChoice('');setNote('');router.refresh();}
  catch(e){setMessage(e instanceof Error?e.message:'The decision could not be saved.')}finally{setBusy(false)}
 }
 async function assign(){setBusy(true);setMessage('');
  const {error}=await adminBrowserClient().rpc('landshop_admin_assign_application',{p_id:id,p_reviewer:who||null});
  setBusy(false);setMessage(error?error.message:who?'Reviewer assigned.':'Reviewer removed.');if(!error)router.refresh()}
 return <div className="la-decision">
  {platform&&canAssign&&<div className="la-confirm"><label htmlFor="assign">Assigned reviewer</label>
   <div className="la-decision-buttons"><select id="assign" value={who} onChange={e=>setWho(e.target.value)}><option value="">Not assigned</option>{reviewers.map(r=><option key={r.user_id} value={r.user_id}>{r.full_name}</option>)}</select>
    <button type="button" className="la-btn la-btn-ghost" disabled={busy||who===(assigned||'')} onClick={assign}>Save</button></div></div>}
  {available.length?<div className="la-decision-buttons">{available.map(a=><button key={a.key} type="button" className={'la-btn la-btn-'+a.tone} aria-pressed={choice===a.key} onClick={()=>{setChoice(a.key);setMessage('')}} disabled={busy}>{a.label}</button>)}</div>
   :<p className="la-note">No further decisions for a {status.replaceAll('_',' ')} application.</p>}
  {picked&&<div className="la-confirm" role="group" aria-label={'Confirm: '+picked.label}>
   <p><strong>{picked.label}?</strong> {picked.hint}</p>
   <label htmlFor="decision-note">{picked.reason?'Reason shown to the customer (required)':'Internal note (optional, not sent to the customer)'}</label>
   <textarea id="decision-note" rows={3} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/>
   <div className="la-decision-buttons"><button type="button" className="la-btn la-btn-orange" onClick={confirm} disabled={busy}>{busy?'Saving…':'Confirm'}</button><button type="button" className="la-btn la-btn-ghost" onClick={()=>setChoice('')} disabled={busy}>Cancel</button></div>
  </div>}
  <p role="status" aria-live="polite" className="la-notice">{message}</p>
 </div>;
}
