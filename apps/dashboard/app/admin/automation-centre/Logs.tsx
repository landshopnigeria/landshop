'use client';
// Execution logs: every queued message and every engine decision, newest first.
// Personal details are not shown here; open the inbox or customer record for those.
import {useMemo, useState} from 'react';
import {when, Pill, Empty} from './ui';
import {toCsv} from '../../../../../packages/shared/comm/export.mjs';

type Row=Record<string,any>;
const STATUS_OPTIONS=['queued','leased','retry','accepted','delivered','failed','uncertain','suppressed','cancelled'];

export default function Logs({outbox,runs,events}:{outbox:Row[];runs:Row[];events:Row[]}){
 const [view,setView]=useState<'messages'|'journeys'|'steps'>('messages');
 const [status,setStatus]=useState('');const [channel,setChannel]=useState('');const [showTests,setShowTests]=useState(true);const [q,setQ]=useState('');
 const msgs=useMemo(()=>outbox.filter(o=>(!status||o.status===status)&&(!channel||o.channel===channel)&&(showTests||!o.is_test)
  &&(!q||`${o.template_id} ${o.last_error||''} ${o.failure_reason||''} ${o.id}`.toLowerCase().includes(q.toLowerCase()))),[outbox,status,channel,showTests,q]);
 function download(){
  const cols=[['created_at','Queued'],['channel','Channel'],['template_id','Template'],['purpose','Kind'],['status','Status'],['is_test','Test'],['attempts','Attempts'],
   ['sent_at','Sent'],['delivered_at','Delivered'],['read_at','Read'],['first_clicked_at','First click'],['replied_at','Replied'],['last_error','Error']];
  const csv=toCsv(msgs.map(o=>Object.fromEntries(cols.map(([k,l])=>[l,o[k]]))),cols.map(c=>c[1]));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=`landshop-message-log-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(a.href);
 }
 return <section className="ac-card" style={{display:'grid',gap:14,minWidth:0}}>
  <div className="ac-row">
   <h2 style={{margin:0}}>Execution logs</h2><span className="ac-spacer"/>
   <div className="ac-row" style={{gap:6}} role="group" aria-label="Log type">
    {([['messages','Messages'],['journeys','Journeys'],['steps','Engine steps']] as const).map(([k,l])=><button key={k} className={`ac-btn small${view===k?' deep':''}`} onClick={()=>setView(k)}>{l}</button>)}</div>
  </div>
  {view==='messages'&&<>
   <div className="ac-row">
    <input className="ac-input" style={{flex:'1 1 200px'}} type="search" placeholder="Search template, error or id" value={q} onChange={e=>setQ(e.target.value)} aria-label="Search messages"/>
    <select className="ac-select" style={{width:'auto'}} value={status} onChange={e=>setStatus(e.target.value)} aria-label="Status"><option value="">Any status</option>{STATUS_OPTIONS.map(s=><option key={s}>{s}</option>)}</select>
    <select className="ac-select" style={{width:'auto'}} value={channel} onChange={e=>setChannel(e.target.value)} aria-label="Channel"><option value="">Any channel</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option></select>
    <label style={{display:'flex',gap:6,alignItems:'center',fontSize:13}}><input type="checkbox" checked={showTests} onChange={e=>setShowTests(e.target.checked)}/>Show test sends</label>
    <button className="ac-btn small" onClick={download} disabled={!msgs.length}>Download CSV</button>
   </div>
   {msgs.length?<div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Queued</th><th>Channel</th><th>Template</th><th>Status</th><th>Progress</th><th>Attempts</th><th>Problem</th></tr></thead><tbody>
    {msgs.map(o=><tr key={o.id}><td>{when(o.created_at)}{o.is_test&&<><br/><Pill value="test"/></>}</td><td style={{textTransform:'capitalize'}}>{o.channel}</td><td>{o.template_id}<br/><small style={{color:'#5a7367'}}>{o.purpose}</small></td>
     <td><Pill value={o.status}/></td>
     <td style={{fontSize:12}}>{[['sent_at','Sent'],['delivered_at','Delivered'],['read_at','Read'],['first_clicked_at','Clicked'],['replied_at','Replied']].filter(([k])=>o[k]).map(([k,l])=><div key={k}>{l} {when(o[k])}</div>)}</td>
     <td className="num">{o.attempts??0}</td><td style={{fontSize:12,maxWidth:280}}>{o.last_error||o.failure_reason||o.cancelled_reason||''}</td></tr>)}
   </tbody></table></div>:<Empty title="No messages match">Messages appear here when a workflow or rule queues them.</Empty>}
  </>}
  {view==='journeys'&&(runs.length?<div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Started</th><th>Workflow</th><th>Status</th><th>Mode</th><th>Current step</th><th>Waiting until</th><th>Reason</th></tr></thead><tbody>
   {runs.map(r=><tr key={r.id}><td>{when(r.started_at)}</td><td><a href={`/admin/automation-centre?tab=workflows&id=${r.workflow_id}`}>v{r.version}</a></td><td><Pill value={r.status}/></td><td>{r.mode}</td><td>{r.current_node||''}</td><td>{when(r.waiting_until)}</td><td style={{fontSize:12}}>{r.cancel_reason||r.error_code||''}</td></tr>)}
  </tbody></table></div>:<Empty title="No journeys yet">Journeys start when an active workflow's trigger happens.</Empty>)}
  {view==='steps'&&(events.length?<div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Time</th><th>Journey</th><th>Step</th><th>What happened</th><th>Details</th></tr></thead><tbody>
   {events.map(e=><tr key={e.id}><td>{when(e.created_at)}</td><td><code style={{fontSize:12}}>{String(e.run_id).slice(0,8)}</code></td><td>{e.node_id}</td><td>{String(e.event_type).replace(/_/g,' ')}</td>
    <td style={{fontSize:12,maxWidth:340,overflowWrap:'anywhere'}}>{Object.entries(e.details||{}).map(([k,v])=>`${k}: ${typeof v==='object'?JSON.stringify(v):v}`).join(' · ')}</td></tr>)}
  </tbody></table></div>:<Empty title="No engine steps recorded yet"/>)}
 </section>;
}
