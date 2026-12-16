'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {adminBrowserClient} from '../../../../lib/admin-browser';
const ACTIONS=[
 {key:'review',label:'Start review',hint:'Customer is told their application is being reviewed.',tone:'ghost'},
 {key:'info_needed',label:'Ask for more information',hint:'Customer is asked to sign in and add what is missing.',tone:'ghost'},
 {key:'approved',label:'Approve',hint:'Customer gets the approval email.',tone:'green'},
 {key:'rejected',label:'Decline',hint:'Customer gets a polite “not approved” email.',tone:'danger'}
] as const;
export default function ApplicationDecision({id,status}:{id:string;status:string}){
 const router=useRouter();
 const [choice,setChoice]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 if(status==='draft'||status==='withdrawn')return <p className="la-note">This application is a {status}. Decisions open once the customer submits it.</p>;
 const picked=ACTIONS.find(a=>a.key===choice);
 async function confirm(){
  if(!picked)return;setBusy(true);setMessage('');
  try{const {error}=await adminBrowserClient().rpc('landshop_admin_application_decision',{p_id:id,p_decision:picked.key,p_note:note.trim()||null});
   if(error)throw Error(error.message.includes('Management')?'Only management can do this.':'The decision could not be saved. Please try again.');
   setMessage('Saved. '+picked.hint);setChoice('');setNote('');router.refresh();}
  catch(e){setMessage(e instanceof Error?e.message:'The decision could not be saved.')}finally{setBusy(false)}
 }
 return <div className="la-decision">
  <div className="la-decision-buttons">{ACTIONS.filter(a=>!(a.key===status||(a.key==='review'&&status==='review'))).map(a=><button key={a.key} type="button" className={'la-btn la-btn-'+a.tone} aria-pressed={choice===a.key} onClick={()=>setChoice(a.key)} disabled={busy}>{a.label}</button>)}</div>
  {picked&&<div className="la-confirm" role="group" aria-label={'Confirm: '+picked.label}>
   <p><strong>{picked.label}?</strong> {picked.hint}</p>
   <label htmlFor="decision-note">Internal note (optional, not sent to the customer)</label>
   <textarea id="decision-note" rows={3} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/>
   <div className="la-decision-buttons"><button type="button" className="la-btn la-btn-orange" onClick={confirm} disabled={busy}>{busy?'Saving…':'Confirm'}</button><button type="button" className="la-btn la-btn-ghost" onClick={()=>setChoice('')} disabled={busy}>Cancel</button></div>
  </div>}
  <p role="status" aria-live="polite" className="la-notice">{message}</p>
 </div>;
}
