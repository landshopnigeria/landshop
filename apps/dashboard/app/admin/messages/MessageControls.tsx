'use client';
import {useState} from 'react';
import Link from '../../../components/IntentLink';
import {adminBrowserClient} from '../../../lib/admin-browser';
export type Journey={id:string;event:string;title:string;when:string;order:number;enabled:boolean;template:string;subject:string;headline:string;body:string;approved:boolean;sent:number};
type Log={id:string;status:string;template:string;subject:string;created_at:string;to:string;name:string;error:string};
const SAMPLE:Record<string,string>={first_name:'Amina',full_name:'Amina Bello',plan:'Develop Land',application_ref:'LS-1A2B3C4D',property:'Famous Gardens',payment_amount:'₦250,000.00',payment_ref:'LS-PAY-0001',reward_amount:'₦50,000.00',referee_name:'Tunde',inspection_date:'Saturday, 20 December 2026',inspection_time:'11:00'};
const fill=(s:string)=>s.replace(/\{\{\s*([a-z_]+)\s*\}\}/g,(_,k)=>SAMPLE[k]??'['+k+']');
const STATUS:Record<string,string>={queued:'Waiting',retry:'Retrying',leased:'Sending',accepted:'Sent',delivered:'Delivered',failed:'Failed',uncertain:'Needs a look',suppressed:'Not sent (opted out or switched off)',cancelled:'Cancelled'};
const mask=(e:string)=>{const [u,d]=e.split('@');return d?(u.slice(0,2)+'•••@'+d):e};
export default function MessageControls({emailOn:initialOn,journeys:initial,counts,log,loadError}:{emailOn:boolean;journeys:Journey[];counts:Record<string,number>;log:Log[];loadError:boolean}){
 const [emailOn,setEmailOn]=useState(initialOn),[journeys,setJourneys]=useState(initial),[confirming,setConfirming]=useState(false),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[preview,setPreview]=useState('');
 async function setChannel(next:boolean){
  setBusy('channel');setNotice('');
  try{const db=adminBrowserClient();const {data,error}=await db.from('landshop_comm_channels').update({enabled:next,updated_at:new Date().toISOString()}).eq('channel','email').select('enabled').maybeSingle();
   if(error||!data)throw Error('Your account cannot change this setting.');setEmailOn(data.enabled===true);setNotice(next?'Automatic emails are on. New customer events will now be queued for sending.':'Automatic emails are off. Nothing new will be queued.');}
  catch(e){setNotice(e instanceof Error?e.message:'Could not change the setting.')}finally{setBusy('');setConfirming(false)}
 }
 async function toggle(j:Journey){
  setBusy(j.id);setNotice('');
  try{const db=adminBrowserClient();const {data,error}=await db.from('landshop_comm_delivery_rules').update({enabled:!j.enabled,updated_at:new Date().toISOString()}).eq('id',j.id).select('enabled').maybeSingle();
   if(error||!data)throw Error('Your account cannot change this message.');setJourneys(list=>list.map(x=>x.id===j.id?{...x,enabled:data.enabled}:x));setNotice(j.title+(data.enabled?' turned on.':' turned off.'));}
  catch(e){setNotice(e instanceof Error?e.message:'Could not change this message.')}finally{setBusy('')}
 }
 const sent=(counts.accepted||0)+(counts.delivered||0),waiting=(counts.queued||0)+(counts.retry||0)+(counts.leased||0),problems=(counts.failed||0)+(counts.uncertain||0);
 if(loadError)return <p className="la-alert" role="alert">Message settings could not be loaded. Your account may need management access.</p>;
 return <>
  <section className={'la-switch-card '+(emailOn?'is-on':'is-off')} aria-labelledby="email-switch-title">
   <div><h2 id="email-switch-title">{emailOn?'Automatic emails are ON':'Automatic emails are OFF'}</h2>
    <p>{emailOn?'Customers receive the emails below when each event happens.':'Events are recorded, but no email is queued. Turn this on when you are ready for customers to start receiving emails.'}</p></div>
   {!confirming?<button type="button" className={'la-btn '+(emailOn?'la-btn-ghost':'la-btn-orange')} disabled={busy==='channel'} onClick={()=>emailOn?setChannel(false):setConfirming(true)}>{emailOn?'Turn off':'Turn on automatic emails'}</button>:
    <div className="la-confirm" role="group" aria-label="Confirm turning on automatic emails"><p>Real customers will start receiving these emails. Continue?</p><button type="button" className="la-btn la-btn-orange" disabled={busy==='channel'} onClick={()=>setChannel(true)}>Yes, turn on</button><button type="button" className="la-btn la-btn-ghost" onClick={()=>setConfirming(false)}>Cancel</button></div>}
  </section>
  <dl className="la-mini-stats la-mini-stats-wide"><div><dt>Messages sent</dt><dd>{sent}</dd></div><div><dt>Waiting to send</dt><dd>{waiting}</dd></div><div><dt>Need a look</dt><dd className={problems?'la-warn':''}>{problems}</dd></div><div><dt>Journeys switched on</dt><dd>{journeys.filter(j=>j.enabled).length} of {journeys.length}</dd></div></dl>
  <p role="status" aria-live="polite" className="la-notice">{notice}</p>
  <section className="la-card"><div className="la-card-head"><h2>Customer journeys</h2><Link href="/admin/communications">Edit email wording →</Link></div>
   <ul className="la-journeys">{journeys.map(j=><li key={j.id} className={j.enabled?'is-on':'is-off'}>
    <div className="la-journey-main"><strong>{j.title}</strong><small>Sends when: {j.when}</small><small>Template {j.template} · “{fill(j.subject)}”{j.sent?' · '+j.sent+' sent':''}</small>{!j.approved&&<small className="la-warn">This template is not approved, so it will not send.</small>}</div>
    <div className="la-journey-actions"><button type="button" className="la-btn la-btn-ghost" aria-expanded={preview===j.id} onClick={()=>setPreview(p=>p===j.id?'':j.id)}>{preview===j.id?'Hide preview':'Preview'}</button>
     <button type="button" role="switch" aria-checked={j.enabled} aria-label={j.title+' email'} className="la-toggle" disabled={busy===j.id} onClick={()=>toggle(j)}><span/></button></div>
    {preview===j.id&&<div className="la-email-preview"><div className="la-email-subject"><small>Subject</small>{fill(j.subject)}</div><div className="la-email-band">{fill(j.headline)}</div><div className="la-email-body"><p><strong>Hello, Amina.</strong></p>{fill(j.body).replace(/^Hello [^,\n]+,\s*/,'').split(/\n\s*\n/).map((p,i)=><p key={i}>{p}</p>)}<span className="la-email-button">Visit your secure account</span></div><small className="la-note">Sample values are shown in place of the customer’s details.</small></div>}
   </li>)}</ul>
  </section>
  <section className="la-card"><div className="la-card-head"><h2>Recent emails</h2><Link href="/admin/communications/delivery">Delivery details →</Link></div>
   {log.length?<div className="la-table-wrap"><table className="la-table"><thead><tr><th scope="col">To</th><th scope="col">Email</th><th scope="col">Status</th><th scope="col">Queued</th></tr></thead><tbody>{log.map(l=><tr key={l.id}><td data-label="To"><strong>{l.name||'Customer'}</strong><small>{mask(l.to)}</small></td><td data-label="Email">{l.subject.replace(/\{\{[^}]+\}\}/g,'…')}</td><td data-label="Status"><span className={'la-pill la-pill-'+l.status}>{STATUS[l.status]||l.status}</span>{l.error&&<small>{l.error}</small>}</td><td data-label="Queued">{new Date(l.created_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'})}</td></tr>)}</tbody></table></div>:<p className="la-empty">No automatic emails yet. They appear here once automatic emails are on and customers take action.</p>}
  </section>
 </>;
}
