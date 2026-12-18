'use client';
import {useState} from 'react';
import Link from '../../../components/IntentLink';
import {useRpc} from '../platform/useRpc';
import Feedback from '../platform/Feedback';
import {naira,date,label,toKobo} from '../platform/format';
type Rule={id:string;name:string;trigger_event:string;level:number;amount_kobo:number|null;percent:number|null;active:boolean;approved_at:string|null};
type Ev={id:string;user_id:string;name:string;amount_kobo:number;status:string;description:string|null;created_at:string;approved_at:string|null;subject_ref:string|null;decision_note:string|null};
const EVENTS={kyc_approved:'Referred person passes KYC',application_approved:'Referred person’s application is approved',payment_verified:'Referred person’s payment is recorded'} as const;
const blank={id:'',name:'',event:'application_approved',level:'1',kind:'amount',value:'',active:false};
export default function RewardDesk({rules,events,canManage}:{rules:Rule[];events:Ev[];canManage:boolean}){
 const rpc=useRpc();
 const [f,setF]=useState(blank),[filter,setFilter]=useState('pending'),[notes,setNotes]=useState<Record<string,string>>({});
 const edit=(r:Rule)=>setF({id:r.id,name:r.name,event:r.trigger_event,level:String(r.level),kind:r.amount_kobo?'amount':'percent',value:r.amount_kobo?String(r.amount_kobo/100):String(r.percent),active:r.active});
 const save=async()=>{const amount=f.kind==='amount'?toKobo(f.value):null,pct=f.kind==='percent'?Number(f.value):null;
  if(f.kind==='amount'&&!amount){rpc.setError('Enter the reward amount in naira.');return}
  if(f.kind==='percent'&&!(pct&&pct>0&&pct<=100)){rpc.setError('Enter a percentage between 0 and 100.');return}
  const ok=await rpc.run('rule','landshop_admin_save_reward_rule',{p_id:f.id||null,p_name:f.name.trim(),p_event:f.event,p_level:Number(f.level),p_amount_kobo:amount,p_percent:pct,p_active:f.active},f.active?'Rule saved and switched on. New qualifying events will create pending rewards.':'Rule saved. It stays off until you switch it on.');
  if(ok!==null)setF(blank)};
 const decide=(e:Ev,d:string)=>rpc.run(e.id+d,'landshop_admin_reward_decision',{p_reward:e.id,p_decision:d,p_note:(notes[e.id]||'').trim()},'Reward marked '+d+'.');
 const shown=events.filter(e=>filter==='all'||e.status===filter);
 const total=(s:string)=>events.filter(e=>e.status===s).reduce((n,e)=>n+Number(e.amount_kobo),0);
 return <>
  <div className="la-kpis pf-kpis">{(['pending','approved','paid','rejected'] as const).map(s=><article key={s} className="la-kpi"><small>{label(s)}</small><strong>{naira(total(s))}</strong><span>{events.filter(e=>e.status===s).length} rewards</span></article>)}</div>
  <div className="la-grid-2">
   <section className="la-card"><div className="la-card-head"><h2>Reward rules</h2></div>
    {rules.length?<div className="la-table-wrap"><table className="la-table"><thead><tr><th>Rule</th><th>When</th><th>Level</th><th>Reward</th><th>Status</th><th/></tr></thead><tbody>
     {rules.map(r=><tr key={r.id}><td><strong>{r.name}</strong></td><td>{EVENTS[r.trigger_event as keyof typeof EVENTS]||r.trigger_event}</td><td>{r.level===1?'Direct upline':'Level '+r.level}</td><td>{r.amount_kobo?naira(r.amount_kobo):r.percent+'%'}</td>
      <td><span className={'la-pill la-pill-'+(r.active?'approved':'pending')}>{r.active?'On since '+date(r.approved_at):'Off'}</span></td><td>{canManage&&<button type="button" className="la-btn la-btn-ghost" onClick={()=>edit(r)}>Edit</button>}</td></tr>)}
    </tbody></table></div>:<p className="la-note">No reward rules yet. Nothing is paid until a rule exists and is switched on.</p>}
   </section>
   {canManage?<section className="la-card"><div className="la-card-head"><h2>{f.id?'Edit rule':'New rule'}</h2>{f.id&&<button type="button" className="la-btn la-btn-ghost" onClick={()=>setF(blank)}>New instead</button>}</div>
    <div className="pf-form">
     <label>Rule name<input value={f.name} maxLength={120} onChange={e=>setF({...f,name:e.target.value})} placeholder="e.g. Direct referral – land approval"/></label>
     <label>When<select value={f.event} onChange={e=>setF({...f,event:e.target.value})}>{Object.entries(EVENTS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     <label>Who earns it<select value={f.level} onChange={e=>setF({...f,level:e.target.value})}>{Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i===0?'Direct upline (level 1)':'Level '+(i+1)+' upline'}</option>)}</select></label>
     <label>Reward type<select value={f.kind} onChange={e=>setF({...f,kind:e.target.value})}><option value="amount">Fixed amount (₦)</option><option value="percent">Percentage of the payment</option></select></label>
     <label>{f.kind==='amount'?'Amount in naira':'Percentage'}<input inputMode="decimal" value={f.value} onChange={e=>setF({...f,value:e.target.value})}/></label>
     <label className="pf-check"><input type="checkbox" checked={f.active} onChange={e=>setF({...f,active:e.target.checked})}/>Switch this rule on (you approve it)</label>
     <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='rule'||f.name.trim().length<3||!f.value} onClick={save}>{rpc.busy==='rule'?'Saving…':'Save rule'}</button>
    </div><Feedback error={rpc.error} notice={rpc.notice}/></section>
   :<section className="la-card"><p className="la-note">You can view rewards. Changing rules or approving rewards needs the “manage rewards” permission.</p></section>}
  </div>
  <section className="la-card"><div className="la-card-head"><h2>Rewards</h2>
   <nav className="la-chips la-chips-small">{['pending','approved','paid','rejected','all'].map(s=><button key={s} type="button" aria-pressed={filter===s} onClick={()=>setFilter(s)}>{label(s)}</button>)}</nav></div>
   {shown.length?<div className="la-table-wrap"><table className="la-table"><thead><tr><th>Date</th><th>Earner</th><th>Reason</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>
    {shown.map(e=><tr key={e.id}><td>{date(e.created_at)}</td><td><Link href={'/admin/customers/'+e.user_id}>{e.name}</Link></td><td>{e.description||'Referral reward'}{e.decision_note&&<small>{e.decision_note}</small>}</td><td>{naira(e.amount_kobo)}</td>
     <td><span className={'la-pill la-pill-'+(e.status==='paid'||e.status==='approved'?'approved':e.status==='rejected'?'rejected':'pending')}>{label(e.status)}</span></td>
     <td>{canManage&&(e.status==='pending'||e.status==='approved')?<div className="pf-row-form"><input aria-label="Decision note" placeholder="Note (required)" value={notes[e.id]||''} onChange={x=>setNotes({...notes,[e.id]:x.target.value})}/>
      {e.status==='pending'?<><button type="button" className="la-btn la-btn-green" disabled={!!rpc.busy||(notes[e.id]||'').trim().length<5} onClick={()=>decide(e,'approved')}>Approve</button><button type="button" className="la-btn la-btn-danger" disabled={!!rpc.busy||(notes[e.id]||'').trim().length<5} onClick={()=>decide(e,'rejected')}>Reject</button></>
      :<button type="button" className="la-btn la-btn-orange" disabled={!!rpc.busy||(notes[e.id]||'').trim().length<5} onClick={()=>decide(e,'paid')}>Mark paid</button>}</div>:'—'}</td></tr>)}
   </tbody></table></div>:<p className="la-note">No rewards in this view.</p>}
  </section>
 </>;
}
