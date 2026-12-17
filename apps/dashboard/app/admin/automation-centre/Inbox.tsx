'use client';
// Unified inbox: WhatsApp, SMS and email replies, calls and internal notes per customer.
// Replies are queued here and sent by the server-side worker, never from the browser.
import {useEffect, useState} from 'react';
import {productLabel, when, db, useAction, Pill, Empty} from './ui';

type Conv={contact_id:string;full_name:string;email:string;phone:string|null;customer_user_id:string|null;product_interest:string|null;assigned_to:string|null;
 last_message_at:string|null;last_message:string|null;last_channel:string|null;last_direction:string|null;unhandled:number;stage:string|null};
const FILTERS:[string,string][]=[['conversations','Conversations'],['unhandled','Needs a reply'],['mine','Assigned to me'],['all','All contacts']];
const CHANNEL_LABEL:Record<string,string>={whatsapp:'WhatsApp',sms:'SMS',email:'Email',call:'Call',note:'Note'};

export default function Inbox({pending,me}:{pending:boolean;me:string}){
 const {run,busy,toast,say}=useAction();
 const [filter,setFilter]=useState('conversations');
 const [search,setSearch]=useState('');
 const [rows,setRows]=useState<Conv[]|null>(null);
 const [error,setError]=useState('');
 const [open,setOpen]=useState<Conv|null>(null);
 const [reload,setReload]=useState(0);

 useEffect(()=>{
  if(pending)return;
  const t=setTimeout(()=>{
   db().rpc('landshop_comm_inbox',{p_filter:filter,p_search:search.trim()||null,p_limit:200}).then(({data,error})=>{
    if(error){setError(error.message);setRows([])}else{setError('');setRows((data||[]) as Conv[])}
   });
  },250);
  return()=>clearTimeout(t);
 },[filter,search,pending,reload]);

 if(pending)return <section className="ac-card"><Empty title="The inbox starts working once the database update is applied">Inbound WhatsApp and SMS replies, calls and notes will appear here, grouped by customer.</Empty></section>;
 return <div className="ac-split">
  {toast}
  <aside className="ac-card" aria-label="Conversations">
   <h2>Inbox</h2>
   <div className="ac-fields" style={{margin:'8px 0 12px'}}>
    <input className="ac-input" type="search" placeholder="Search name, email or phone" value={search} onChange={e=>setSearch(e.target.value)} aria-label="Search conversations"/>
    <div className="ac-row" style={{gap:6}}>{FILTERS.map(([k,l])=><button key={k} className={`ac-btn small${filter===k?' deep':''}`} onClick={()=>setFilter(k)}>{l}</button>)}</div>
   </div>
   {error&&<p className="ac-banner">{error}</p>}
   {rows===null?<p>Loading…</p>:rows.length?<div className="ac-list">{rows.map(r=><button key={r.contact_id} aria-current={open?.contact_id===r.contact_id} onClick={()=>setOpen(r)}>
    <b>{r.full_name||r.email}{r.unhandled>0&&<span className="ac-pill pending" style={{marginLeft:6}}>{r.unhandled} new</span>}</b>
    <span>{r.last_channel?`${CHANNEL_LABEL[r.last_channel]||r.last_channel} · `:''}{r.last_message?r.last_message.slice(0,70):'No messages yet'}</span>
    <span>{when(r.last_message_at)}{r.product_interest?` · ${productLabel(r.product_interest)}`:''}</span></button>)}</div>
    :<Empty title={filter==='unhandled'?'Nothing waiting for a reply':'No conversations yet'}>Replies from customers appear here once WhatsApp or SMS is connected.</Empty>}
  </aside>
  {open?<Conversation key={open.contact_id} c={open} me={me} run={run} busy={busy} say={say} onChange={()=>setReload(x=>x+1)}/>
   :<section className="ac-card"><Empty title="Choose a conversation">You can reply, log a call, add a note, assign it to yourself and mark it handled.</Empty></section>}
 </div>;
}

function Conversation({c,me,run,busy,say,onChange}:{c:Conv;me:string;run:ReturnType<typeof useAction>['run'];busy:boolean;say:(t:string,e?:boolean)=>void;onChange:()=>void}){
 const [msgs,setMsgs]=useState<any[]|null>(null);
 const [contact,setContact]=useState<any>(null);
 const [mode,setMode]=useState<'reply'|'call'|'note'>('reply');
 const [channel,setChannel]=useState<string>(c.last_channel&&['whatsapp','sms','email'].includes(c.last_channel)?c.last_channel:'whatsapp');
 const [text,setText]=useState('');
 const [outcome,setOutcome]=useState('answered');
 const [minutes,setMinutes]=useState('');
 const load=async()=>{
  const [m,ct]=await Promise.all([
   db().from('landshop_comm_messages').select('*').eq('contact_id',c.contact_id).order('occurred_at',{ascending:true}).limit(300),
   db().from('landshop_comm_contacts').select('id,full_name,email,phone,whatsapp_phone,marketing_consent,whatsapp_opt_in,sms_opt_in,last_inbound_at,assigned_to,timezone,status').eq('id',c.contact_id).maybeSingle()
  ]);
  setMsgs(m.data||[]);setContact(ct.data);
 };
 useEffect(()=>{load()},[c.contact_id]);
 const waOpen=contact?.last_inbound_at&&Date.now()-new Date(contact.last_inbound_at).getTime()<24*3600e3;

 async function send(){
  const body=text.trim();
  if(mode!=='call'&&body.length<1){say('Write a message first.',true);return}
  if(mode==='reply'&&channel==='whatsapp'&&!waOpen){say('WhatsApp only allows free replies within 24 hours of the customer\'s last message. Use an approved template from a workflow instead.',true);return}
  if(mode==='reply'&&channel!=='email'&&!(contact?.whatsapp_phone||contact?.phone)){say('This customer has no phone number on record.',true);return}
  const row:any=mode==='reply'?{contact_id:c.contact_id,channel,direction:'outbound',body,status:'queued',author_id:me}
   :mode==='note'?{contact_id:c.contact_id,channel:'note',direction:'internal',body,status:'recorded',author_id:me}
   :{contact_id:c.contact_id,channel:'call',direction:'outbound',body,status:'recorded',author_id:me,call_outcome:outcome,call_duration_seconds:minutes?Math.round(Number(minutes)*60):null};
  const ok=await run(()=>db().from('landshop_comm_messages').insert(row).select('id').single(),
   mode==='reply'?'Reply queued. It is sent at the next sending run.':mode==='note'?'Note added.':'Call logged.',{refresh:false});
  if(ok){setText('');setMinutes('');load();onChange()}
 }
 async function handled(){
  const ok=await run(()=>db().from('landshop_comm_messages').update({handled_at:new Date().toISOString()}).eq('contact_id',c.contact_id).eq('direction','inbound').is('handled_at',null).select('id'),'Marked as handled.',{refresh:false});
  if(ok){load();onChange()}
 }
 async function assign(toMe:boolean){
  const ok=await run(async()=>{
   await db().from('landshop_comm_assignments').update({ended_at:new Date().toISOString()}).eq('contact_id',c.contact_id).is('ended_at',null);
   if(toMe){const a=await db().from('landshop_comm_assignments').insert({contact_id:c.contact_id,assignee_id:me,assigned_by:me});if(a.error)return a}
   return db().from('landshop_comm_contacts').update({assigned_to:toMe?me:null}).eq('id',c.contact_id).select('id');
  },toMe?'Assigned to you.':'Unassigned.',{refresh:false});
  if(ok){load();onChange()}
 }

 return <section className="ac-card" style={{display:'grid',gap:14,minWidth:0}}>
  <div className="ac-row">
   <div><h2 style={{margin:0}}>{c.full_name||c.email}</h2>
    <small style={{color:'#5a7367'}}>{[c.email,contact?.phone].filter(Boolean).join(' · ')}{c.product_interest?` · interested in ${productLabel(c.product_interest)}`:''}{c.stage?` · ${c.stage}`:''}</small></div>
   <span className="ac-spacer"/>
   {contact?.assigned_to===me?<button className="ac-btn small" onClick={()=>assign(false)} disabled={busy}>Unassign</button>:<button className="ac-btn small" onClick={()=>assign(true)} disabled={busy}>Assign to me</button>}
   <button className="ac-btn small green" onClick={handled} disabled={busy||!c.unhandled}>Mark handled</button>
   {c.customer_user_id&&<a className="ac-btn small" href={`/admin/customers/${c.customer_user_id}`}>Customer record</a>}
  </div>
  <div className="ac-row" style={{gap:6,fontSize:12}}>
   <Pill value={contact?.marketing_consent?'approved':'draft'} label={`Marketing ${contact?.marketing_consent?'allowed':'not allowed'}`}/>
   <Pill value={contact?.whatsapp_opt_in?'approved':'draft'} label={`WhatsApp ${contact?.whatsapp_opt_in?'opted in':'not opted in'}`}/>
   <Pill value={contact?.sms_opt_in?'approved':'draft'} label={`SMS ${contact?.sms_opt_in?'opted in':'not opted in'}`}/>
   {waOpen&&<Pill value="active" label="WhatsApp reply window open"/>}
  </div>
  <div className="ac-thread" aria-live="polite">
   {msgs===null?<p>Loading…</p>:msgs.length?msgs.map(m=><div key={m.id} className={`ac-msg ${m.direction==='internal'?'note':m.direction}`}>
    {m.channel==='call'?`Call (${String(m.call_outcome||'').replace(/_/g,' ')}${m.call_duration_seconds?`, ${Math.round(m.call_duration_seconds/60)} min`:''})${m.body?'\n'+m.body:''}`:m.body}
    <small>{CHANNEL_LABEL[m.channel]||m.channel} · {when(m.occurred_at)}{m.direction==='outbound'&&m.channel!=='call'?` · ${m.status}`:''}{m.direction==='inbound'&&!m.handled_at?' · needs a reply':''}</small></div>)
    :<Empty title="No messages yet"/>}
  </div>
  <div style={{display:'grid',gap:10}}>
   <div className="ac-row" style={{gap:6}} role="group" aria-label="What to add">
    {(['reply','call','note'] as const).map(k=><button key={k} className={`ac-btn small${mode===k?' deep':''}`} onClick={()=>setMode(k)}>{k==='reply'?'Reply':k==='call'?'Log a call':'Internal note'}</button>)}
    <span className="ac-spacer"/>
    {mode==='reply'&&<select className="ac-select" style={{width:'auto'}} value={channel} onChange={e=>setChannel(e.target.value)} aria-label="Reply channel"><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option><option value="email">Email</option></select>}
    {mode==='call'&&<><select className="ac-select" style={{width:'auto'}} value={outcome} onChange={e=>setOutcome(e.target.value)} aria-label="Call outcome">
     <option value="answered">Answered</option><option value="no_answer">No answer</option><option value="busy">Busy</option><option value="voicemail">Voicemail</option><option value="callback_requested">Asked for a call back</option><option value="wrong_number">Wrong number</option></select>
     <input className="ac-input" style={{width:110}} type="number" min={0} placeholder="Minutes" value={minutes} onChange={e=>setMinutes(e.target.value)} aria-label="Call length in minutes"/></>}
   </div>
   <textarea className="ac-textarea" value={text} maxLength={mode==='reply'&&channel==='sms'?459:2000} onChange={e=>setText(e.target.value)}
    placeholder={mode==='reply'?'Write your reply':mode==='call'?'What was discussed (optional)':'Only staff can see notes'} aria-label="Message"/>
   {mode==='reply'&&channel==='whatsapp'&&!waOpen&&<p className="ac-banner" style={{margin:0}}>The customer has not written on WhatsApp in the last 24 hours, so WhatsApp only allows approved templates. Reply by SMS or email, or start a workflow.</p>}
   <div className="ac-row end"><button className="ac-btn primary" onClick={send} disabled={busy}>{mode==='reply'?'Queue reply':mode==='call'?'Save call':'Add note'}</button></div>
  </div>
 </section>;
}
