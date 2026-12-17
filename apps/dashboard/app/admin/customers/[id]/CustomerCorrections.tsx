'use client';
import {useCallback,useEffect,useState} from 'react';
import {adminBrowserClient} from '../../../../lib/admin-browser';
import {useRpc} from '../../platform/useRpc';
import Feedback from '../../platform/Feedback';
import {date,dateTime,label} from '../../platform/format';
/**
 * Customer corrections (owner request 17 Dec 2026): instead of deleting a registration with a mistake,
 * reopen it so the customer corrects it themselves. They get an email (when the email channel is on)
 * and a notice on their dashboard. Also: resend, cancel, and reversible account suspend/remove/restore.
 * Every action is checked and audited in the database.
 */
type Any=Record<string,any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROFILE_FIELDS:[string,string][]=[['full_name','Full name'],['date_of_birth','Date of birth'],['phone','Phone'],['gender','Gender'],['nationality','Nationality'],['address','Address']];
export default function CustomerCorrections({id,applications,accountState,can}:{id:string;applications:Any[];accountState:string;can:Any}){
 const rpc=useRpc();
 const [list,setList]=useState<Any[]|null>(null),[open,setOpen]=useState(false);
 const [f,setF]=useState({scope:'profile',app:'',fields:['full_name'] as string[],message:'',days:'14'});
 const [acct,setAcct]=useState({state:'',reason:''});
 const load=useCallback(async()=>{const {data,error}=await adminBrowserClient().rpc('landshop_admin_customer_corrections',{p_customer:id});setList(error?null:(data as Any[])||[])},[id]);
 useEffect(()=>{load()},[load]);
 const reopenable=applications.filter(a=>!['draft','cancelled','withdrawn','completed'].includes(a.status));
 const send=async()=>{
  const ok=await rpc.run('req','landshop_admin_request_correction',{p_customer:id,p_scope:f.scope,p_application:f.scope==='application'?f.app:null,p_fields:f.fields,p_message:f.message.trim(),p_days:Number(f.days)},
   f.scope==='profile'?'Registration reopened. The customer can now correct the selected details from their dashboard.':'Application reopened. The customer can edit and resubmit it.');
  if(ok!==null){setOpen(false);setF({...f,message:''});load()}};
 const act=async(key:string,fn:string,args:Record<string,unknown>,msg:string)=>{if(await rpc.run(key,fn,args,msg)!==null)load()};
 const toggle=(k:string)=>setF({...f,fields:f.fields.includes(k)?f.fields.filter(x=>x!==k):[...f.fields,k]});
 const STATES:[string,string][]=accountState==='active'?[['suspended','Suspend access'],['archived','Remove customer (reversible)']]:[['active','Restore access']];
 return <article className="la-card"><div className="la-card-head"><h2>Corrections and account</h2>
   {can.edit&&<button type="button" className="la-btn la-btn-orange" onClick={()=>setOpen(!open)}>{open?'Close':'Reopen for correction'}</button>}</div>
  <Feedback error={rpc.error} notice={rpc.notice}/>
  {open&&<div className="la-confirm"><div className="pf-form pf-form-2">
   <label>What should the customer correct?<select value={f.scope} onChange={e=>setF({...f,scope:e.target.value,fields:e.target.value==='profile'?['full_name']:[]})}>
    <option value="profile">Registration details (name, date of birth, contact, address)</option>
    <option value="application" disabled={!reopenable.length}>An application{reopenable.length?'':' (none can be reopened)'}</option></select></label>
   {f.scope==='application'?<label>Application<select value={f.app} onChange={e=>setF({...f,app:e.target.value})}><option value="">Choose…</option>
     {reopenable.map(a=><option key={a.id} value={a.id}>{a.reference||a.id.slice(0,8)} · {label(a.kind)} · {label(a.status)}</option>)}</select></label>
    :<fieldset className="pf-wide"><legend>Details to correct</legend><div className="pf-actions">{PROFILE_FIELDS.map(([k,l])=><label key={k} className="pf-check"><input type="checkbox" checked={f.fields.includes(k)} onChange={()=>toggle(k)}/>{l}</label>)}</div></fieldset>}
   <label className="pf-wide">Message to the customer<textarea rows={3} maxLength={1000} value={f.message} onChange={e=>setF({...f,message:e.target.value})} placeholder="e.g. Your surname is spelt differently from your ID card. Please correct it."/></label>
   <label>Open for<select value={f.days} onChange={e=>setF({...f,days:e.target.value})}>{['3','7','14','30'].map(d=><option key={d} value={d}>{d} days</option>)}</select></label>
   <p className="la-note pf-wide">{f.scope==='application'?'The application goes back to the customer as an editable draft. When they submit it again it returns to your review queue. Cancelling the request puts it back where it was.':'The customer sees a notice on their dashboard and gets an email once email sending is on. Their name and date of birth unlock until they save.'}</p>
   <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='req'||f.message.trim().length<10||(f.scope==='application'&&!f.app)||(f.scope==='profile'&&!f.fields.length)} onClick={send}>{rpc.busy==='req'?'Sending…':'Reopen and notify customer'}</button>
  </div></div>}
  {list===null?<p className="la-note">Correction requests appear here once the platform database update is applied.</p>
   :list.length?<ul className="la-plain pf-list">{list.map(r=><li key={r.id}>
     <strong>{r.scope==='profile'?'Registration details':'Application '+(r.application_ref||'')}</strong> <span className={'la-pill la-pill-'+(r.status==='completed'?'approved':r.status==='open'?'pending':'rejected')}>{label(r.status)}</span>
     <small>{r.message}{r.fields?.length?' · '+r.fields.map(label).join(', '):''}</small>
     <small>Requested {dateTime(r.created_at)}{r.by?' by '+r.by:''} · sent {r.sends}×{r.last_sent?' (last '+dateTime(r.last_sent)+')':''}{r.status==='open'?' · open until '+date(r.expires_at):''}{r.completed_at?' · corrected '+dateTime(r.completed_at):''}{r.cancel_reason?' · '+r.cancel_reason:''}</small>
     {can.edit&&r.status==='open'&&<div className="pf-actions"><button type="button" className="la-btn la-btn-ghost" disabled={!!rpc.busy} onClick={()=>act('rs'+r.id,'landshop_admin_resend_correction',{p_id:r.id},'Reminder sent to the customer.')}>Resend</button>
      <button type="button" className="la-btn la-btn-danger" disabled={!!rpc.busy} onClick={()=>act('cx'+r.id,'landshop_admin_cancel_correction',{p_id:r.id,p_reason:'Cancelled by staff'},'Correction request cancelled.')}>Cancel request</button></div>}
    </li>)}</ul>:<p className="la-note">No correction requests for this customer.</p>}
  {can.suspend&&<div className="la-confirm"><p><strong>Account access:</strong> {label(accountState)}. Removing a customer is reversible: their records, payments and history are kept and access can be restored.</p>
   <div className="pf-row-form"><select aria-label="Account action" value={acct.state} onChange={e=>setAcct({...acct,state:e.target.value})}><option value="">Choose an action…</option>{STATES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
    <input aria-label="Reason" placeholder="Reason (at least 10 characters)" value={acct.reason} maxLength={1000} onChange={e=>setAcct({...acct,reason:e.target.value})}/>
    <button type="button" className={'la-btn '+(acct.state==='active'?'la-btn-green':'la-btn-danger')} disabled={!acct.state||acct.reason.trim().length<10||!!rpc.busy}
     onClick={async()=>{if(await rpc.run('acct','landshop_command_account_state',{p_user:id,p_state:acct.state,p_reason:acct.reason.trim()},acct.state==='active'?'Access restored.':acct.state==='archived'?'Customer removed. You can restore them at any time.':'Access suspended.')!==null)setAcct({state:'',reason:''})}}>Apply</button></div></div>}
 </article>;
}
