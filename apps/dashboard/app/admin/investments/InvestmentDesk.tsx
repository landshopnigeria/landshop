'use client';
import {useState} from 'react';
import Link from '../../../components/IntentLink';
import {adminBrowserClient} from '../../../lib/admin-browser';
import {useRpc} from '../platform/useRpc';
import Feedback from '../platform/Feedback';
import {naira,date,label,toKobo} from '../platform/format';
type Pay={id:string;investment_id:string;amount_kobo:number;paid_at:string;method:string;reference:string;reversed_at:string|null;reversal_reason:string|null;note:string|null};
type Inv={id:string;reference:string;customer_id:string;customer:string;application_id:string|null;project_id:string|null;name:string;category:string;start_date:string;principal_kobo:number;payment_plan:string;status:string;paid_kobo:number;overdue_kobo:number;payments:Pay[]};
type Project={id:string;slug:string;name:string;status:string;state:string|null;location:string|null;summary:string|null;starts_on:string|null;completes_on:string|null;is_public:boolean};
type Milestone={id:string;project_id:string;title:string;detail:string|null;due_on:string|null;completed_on:string|null;status:string;sort:number;is_public:boolean};
type Found={user_id:string;name:string|null;code:string;email:string};
const CATS=['land','house','incubate','mortgage','thrift','other'];
const today=()=>new Date().toISOString().slice(0,10);
export default function InvestmentDesk({rows,projects,milestones,can}:{rows:Inv[];projects:Project[];milestones:Milestone[];can:{manage:boolean;pay:boolean}}){
 const [tab,setTab]=useState<'list'|'new'|'projects'>('list'),[open,setOpen]=useState(''),[q,setQ]=useState(''),[status,setStatus]=useState('');
 const rpc=useRpc();
 const shown=rows.filter(r=>(!status||r.status===status)&&(!q||(r.reference+' '+r.customer+' '+r.name).toLowerCase().includes(q.toLowerCase())));
 const totals={principal:rows.filter(r=>r.status!=='cancelled').reduce((s,r)=>s+Number(r.principal_kobo),0),paid:rows.reduce((s,r)=>s+r.paid_kobo,0),overdue:rows.reduce((s,r)=>s+r.overdue_kobo,0)};
 return <>
  <div className="la-kpis pf-kpis">{[['Committed',naira(totals.principal)],['Received',naira(totals.paid)],['Outstanding',naira(Math.max(totals.principal-totals.paid,0))],['Overdue',naira(totals.overdue)]].map(([k,v])=><article key={k} className="la-kpi"><small>{k}</small><strong>{v}</strong></article>)}</div>
  <nav className="la-chips" aria-label="Investment views">{([['list','Investments ('+rows.length+')'],['new','Record a new investment'],['projects','Projects & milestones ('+projects.length+')']] as const).map(([k,l])=><button key={k} type="button" aria-pressed={tab===k} onClick={()=>setTab(k)}>{l}</button>)}</nav>
  <Feedback error={rpc.error} notice={rpc.notice}/>
  {tab==='list'&&<section className="la-card">
   <div className="la-toolbar"><input type="search" placeholder="Reference, customer or name" value={q} onChange={e=>setQ(e.target.value)} aria-label="Filter investments"/>
    <select value={status} onChange={e=>setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{['pending','active','completed','defaulted','cancelled'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></div>
   {shown.length?<div className="la-table-wrap"><table className="la-table"><thead><tr><th>Reference</th><th>Customer</th><th>Investment</th><th>Started</th><th>Amount</th><th>Paid</th><th>Overdue</th><th>Status</th><th/></tr></thead><tbody>
    {shown.map(r=><InvRow key={r.id} r={r} open={open===r.id} toggle={()=>setOpen(open===r.id?'':r.id)} can={can} rpc={rpc} projects={projects}/>)}
   </tbody></table></div>:<p className="la-note">{rows.length?'No investment matches this filter.':'No investments recorded yet. Use “Record a new investment” after an application is approved.'}</p>}
  </section>}
  {tab==='new'&&(can.manage?<NewInvestment projects={projects} rpc={rpc} done={()=>setTab('list')}/>:<section className="la-card"><p className="la-note">Recording investments needs the “manage investments” permission.</p></section>)}
  {tab==='projects'&&<Projects projects={projects} milestones={milestones} canManage={can.manage} rpc={rpc}/>}
 </>;
}
type Rpc=ReturnType<typeof useRpc>;
function InvRow({r,open,toggle,can,rpc,projects}:{r:Inv;open:boolean;toggle:()=>void;can:{manage:boolean;pay:boolean};rpc:Rpc;projects:Project[]}){
 const [schedule,setSchedule]=useState<{sequence:number;due_date:string;amount_kobo:number;paid_kobo:number;status:string}[]|null>(null);
 const [pay,setPay]=useState({amount:'',at:today(),method:'bank_transfer',ref:'',note:''}),[rev,setRev]=useState<Record<string,string>>({}),[st,setSt]=useState({status:r.status,reason:''});
 const expand=async()=>{toggle();if(!schedule){const {data}=await adminBrowserClient().from('investment_instalments').select('sequence,due_date,amount_kobo,paid_kobo,status').eq('investment_id',r.id).order('sequence');setSchedule(data||[])}};
 const record=async()=>{const k=toKobo(pay.amount);if(!k){rpc.setError('Enter the amount received in naira.');return}
  const ok=await rpc.run('pay'+r.id,'landshop_admin_record_payment',{p_investment:r.id,p_amount_kobo:k,p_paid_at:new Date(pay.at+'T12:00:00+01:00').toISOString(),p_method:pay.method,p_reference:pay.ref.trim(),p_intent:null,p_note:pay.note.trim()||null},naira(k)+' recorded against '+r.reference+'. The customer is notified.');
  if(ok!==null){setPay({amount:'',at:today(),method:'bank_transfer',ref:'',note:''});setSchedule(null)}};
 const pct=r.principal_kobo?Math.min(100,Math.round(r.paid_kobo/r.principal_kobo*100)):0;
 return <><tr>
  <td><strong>{r.reference}</strong></td><td><Link href={'/admin/customers/'+r.customer_id}>{r.customer}</Link></td><td>{r.name}<small>{label(r.category)} · {label(r.payment_plan)}{r.project_id?' · '+(projects.find(p=>p.id===r.project_id)?.name||''):''}</small></td>
  <td>{date(r.start_date)}</td><td>{naira(r.principal_kobo)}</td><td>{naira(r.paid_kobo)}<small>{pct}%</small></td><td>{r.overdue_kobo>0?<strong className="pf-warn">{naira(r.overdue_kobo)}</strong>:'—'}</td>
  <td><span className={'la-pill la-pill-'+(r.status==='active'||r.status==='completed'?'approved':r.status==='defaulted'||r.status==='cancelled'?'rejected':'pending')}>{label(r.status)}</span></td>
  <td><button type="button" className="la-btn la-btn-ghost" aria-expanded={open} onClick={expand}>{open?'Close':'Manage'}</button></td></tr>
  {open&&<tr className="pf-expand"><td colSpan={9}><div className="pf-expand-grid">
   <div><h3>Payment schedule</h3>{schedule===null?<p className="la-note">Loading…</p>:schedule.length?<table className="la-table"><thead><tr><th>#</th><th>Due</th><th>Amount</th><th>Paid</th><th>Status</th></tr></thead><tbody>{schedule.map(s=><tr key={s.sequence}><td>{s.sequence}</td><td>{date(s.due_date)}</td><td>{naira(s.amount_kobo)}</td><td>{naira(s.paid_kobo)}</td><td>{label(s.status)}</td></tr>)}</tbody></table>:<p className="la-note">One-off payment (no instalments).</p>}
    <h3>Payments</h3>{r.payments.length?<ul className="la-plain pf-list">{r.payments.map(p=><li key={p.id} className={p.reversed_at?'pf-struck':''}><strong>{naira(p.amount_kobo)}</strong> on {date(p.paid_at)} · {label(p.method)} · {p.reference}{p.reversed_at&&<small>Reversed: {p.reversal_reason}</small>}
     {can.pay&&!p.reversed_at&&<div className="pf-row-form"><input aria-label="Reason for reversal" placeholder="Reason to reverse (15+ characters)" value={rev[p.id]||''} onChange={e=>setRev({...rev,[p.id]:e.target.value})}/><button type="button" className="la-btn la-btn-danger" disabled={!!rpc.busy||(rev[p.id]||'').trim().length<15} onClick={()=>rpc.run('rev'+p.id,'landshop_admin_reverse_payment',{p_payment:p.id,p_reason:(rev[p.id]||'').trim()},'Payment reversed and the schedule recalculated.')}>Reverse</button></div>}</li>)}</ul>:<p className="la-note">No payments yet.</p>}</div>
   <div className="la-stack">{can.pay&&<div className="la-confirm"><h3>Record a payment</h3><div className="pf-form">
     <label>Amount received (₦)<input inputMode="decimal" value={pay.amount} onChange={e=>setPay({...pay,amount:e.target.value})}/></label>
     <label>Date received<input type="date" max={today()} value={pay.at} onChange={e=>setPay({...pay,at:e.target.value})}/></label>
     <label>Method<select value={pay.method} onChange={e=>setPay({...pay,method:e.target.value})}>{['bank_transfer','paystack','cash','cheque','other'].map(m=><option key={m} value={m}>{label(m)}</option>)}</select></label>
     <label>Bank / receipt reference<input value={pay.ref} maxLength={120} onChange={e=>setPay({...pay,ref:e.target.value})}/></label>
     <label>Note (optional)<input value={pay.note} maxLength={1000} onChange={e=>setPay({...pay,note:e.target.value})}/></label>
     <button type="button" className="la-btn la-btn-orange" disabled={!!rpc.busy||!pay.amount||pay.ref.trim().length<3} onClick={record}>{rpc.busy==='pay'+r.id?'Saving…':'Record payment'}</button></div></div>}
    {can.manage&&<div className="la-confirm"><h3>Change status</h3><div className="pf-form">
     <label>Status<select value={st.status} onChange={e=>setSt({...st,status:e.target.value})}>{['pending','active','completed','defaulted','cancelled'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
     <label>Reason<input value={st.reason} maxLength={500} onChange={e=>setSt({...st,reason:e.target.value})}/></label>
     <button type="button" className="la-btn la-btn-ghost" disabled={!!rpc.busy||st.status===r.status||st.reason.trim().length<10} onClick={()=>rpc.run('st'+r.id,'landshop_admin_set_investment_status',{p_investment:r.id,p_status:st.status,p_reason:st.reason.trim()},'Status changed to '+label(st.status)+'.')}>Save status</button></div></div>}</div>
  </div></td></tr>}</>;
}
function NewInvestment({projects,rpc,done}:{projects:Project[];rpc:Rpc;done:()=>void}){
 const [search,setSearch]=useState(''),[found,setFound]=useState<Found[]>([]),[who,setWho]=useState<Found|null>(null),[apps,setApps]=useState<{id:string;reference:string|null;kind:string}[]>([]);
 const [f,setF]=useState({application:'',project:'',name:'',category:'land',start:today(),amount:'',plan:'outright',count:'12',first:today(),terms:'',guarantee:''});
 const find=async()=>{const {data,error}=await adminBrowserClient().rpc('landshop_admin_customer_search',{p_search:search.trim(),p_limit:10});if(error){rpc.setError(error.message);return}setFound((data?.rows||[]) as Found[])};
 const pick=async(c:Found)=>{setWho(c);setFound([]);const {data}=await adminBrowserClient().from('applications').select('id,reference,kind').eq('applicant_id',c.user_id).in('status',['approved','completed']);setApps(data||[])};
 const save=async()=>{const k=toKobo(f.amount);if(!who||!k){rpc.setError('Choose the customer and enter the amount.');return}
  const ok=await rpc.run('new','landshop_admin_create_investment',{p_customer:who.user_id,p_application:f.application||null,p_project:f.project||null,p_property:null,p_name:f.name.trim(),p_category:f.category,p_start:f.start,p_principal_kobo:k,p_plan:f.plan,p_instalments:f.plan==='instalment'?Number(f.count):null,p_first_due:f.plan==='instalment'?f.first:null,p_terms:f.terms.trim()||null,p_guarantee:f.guarantee.trim()||null},'Investment recorded for '+(who.name||who.code)+'. It now shows in their portal.');
  if(ok!==null)done()};
 return <section className="la-card"><div className="la-card-head"><h2>Record a new investment</h2></div>
  {!who?<><div className="la-toolbar"><input type="search" placeholder="Customer name, email, phone or LSP code" value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();find()}}} aria-label="Find customer"/><button type="button" className="la-btn la-btn-green" onClick={find}>Find</button></div>
   <ul className="la-plain pf-list">{found.map(c=><li key={c.user_id}><button type="button" className="la-row-link" onClick={()=>pick(c)}>{c.code} · {c.name||'Name not given'}</button><small>{c.email}</small></li>)}</ul></>
  :<p>Customer: <strong>{who.code} · {who.name}</strong> <button type="button" className="la-btn la-btn-ghost" onClick={()=>{setWho(null);setApps([])}}>Change</button></p>}
  {who&&<div className="pf-form pf-form-2">
   <label>Approved application<select value={f.application} onChange={e=>setF({...f,application:e.target.value})}><option value="">Not linked</option>{apps.map(a=><option key={a.id} value={a.id}>{a.reference||a.id.slice(0,8)} · {label(a.kind)}</option>)}</select></label>
   <label>Project<select value={f.project} onChange={e=>setF({...f,project:e.target.value})}><option value="">None</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>Investment name<input value={f.name} maxLength={200} onChange={e=>setF({...f,name:e.target.value})} placeholder="e.g. Famous Gardens – 500 sqm plot"/></label>
   <label>Category<select value={f.category} onChange={e=>setF({...f,category:e.target.value})}>{CATS.map(c=><option key={c} value={c}>{label(c)}</option>)}</select></label>
   <label>Start date<input type="date" value={f.start} onChange={e=>setF({...f,start:e.target.value})}/></label>
   <label>Contract amount (₦)<input inputMode="decimal" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})}/></label>
   <label>Payment plan<select value={f.plan} onChange={e=>setF({...f,plan:e.target.value})}><option value="outright">Outright</option><option value="instalment">Monthly instalments</option><option value="mortgage">Mortgage</option></select></label>
   {f.plan==='instalment'&&<><label>Number of monthly instalments<input type="number" min={2} max={360} value={f.count} onChange={e=>setF({...f,count:e.target.value})}/></label>
    <label>First due date<input type="date" value={f.first} onChange={e=>setF({...f,first:e.target.value})}/></label></>}
   <label className="pf-wide">Contract terms shown to the customer<textarea rows={3} maxLength={4000} value={f.terms} onChange={e=>setF({...f,terms:e.target.value})}/></label>
   <label className="pf-wide">Documented guarantee or benefit (only if written in the signed contract)<textarea rows={2} maxLength={2000} value={f.guarantee} onChange={e=>setF({...f,guarantee:e.target.value})}/></label>
   <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='new'||f.name.trim().length<2||!f.amount} onClick={save}>{rpc.busy==='new'?'Saving…':'Record investment'}</button>
  </div>}
 </section>;
}
function Projects({projects,milestones,canManage,rpc}:{projects:Project[];milestones:Milestone[];canManage:boolean;rpc:Rpc}){
 const blank={id:'',slug:'',name:'',status:'planning',state:'',location:'',summary:'',starts:'',completes:'',pub:false};
 const [p,setP]=useState(blank),[m,setM]=useState({project:'',title:'',detail:'',due:'',done:'',status:'planned',pub:false});
 const saveP=async()=>{const slug=(p.slug||p.name).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const ok=await rpc.run('proj','landshop_admin_save_project',{p_id:p.id||null,p_slug:slug,p_name:p.name.trim(),p_status:p.status,p_state:p.state.trim()||null,p_location:p.location.trim()||null,p_summary:p.summary.trim()||null,p_starts:p.starts||null,p_completes:p.completes||null,p_public:p.pub,p_estate:null},'Project saved.');if(ok!==null)setP(blank)};
 const saveM=async()=>{const ok=await rpc.run('ms','landshop_admin_save_milestone',{p_id:null,p_project:m.project,p_title:m.title.trim(),p_detail:m.detail.trim()||null,p_due:m.due||null,p_completed:m.done||null,p_status:m.status,p_sort:milestones.filter(x=>x.project_id===m.project).length,p_public:m.pub},'Milestone added. Investors in this project see it in their portal.');if(ok!==null)setM({...m,title:'',detail:'',due:'',done:''})};
 return <div className="la-grid-2">
  <section className="la-card la-span-2"><div className="la-card-head"><h2>Projects</h2></div>
   {projects.length?<ul className="la-plain pf-list">{projects.map(x=><li key={x.id}><strong>{x.name}</strong> <span className="la-pill la-pill-review">{label(x.status)}</span>{x.is_public&&<span className="la-pill la-pill-approved">Public</span>}<small>{[x.location,x.state].filter(Boolean).join(', ')}{x.starts_on?' · '+date(x.starts_on)+' – '+date(x.completes_on):''}</small>
    <ol className="la-timeline">{milestones.filter(ms=>ms.project_id===x.id).map(ms=><li key={ms.id}><strong>{ms.title}</strong><small>{label(ms.status)}{ms.due_on?' · due '+date(ms.due_on):''}{ms.completed_on?' · done '+date(ms.completed_on):''}{ms.is_public?' · public':''}</small></li>)}</ol>
    {canManage&&<button type="button" className="la-btn la-btn-ghost" onClick={()=>setP({id:x.id,slug:x.slug,name:x.name,status:x.status,state:x.state||'',location:x.location||'',summary:x.summary||'',starts:x.starts_on||'',completes:x.completes_on||'',pub:x.is_public})}>Edit project</button>}</li>)}</ul>:<p className="la-note">No projects yet.</p>}</section>
  {canManage&&<><section className="la-card"><div className="la-card-head"><h2>{p.id?'Edit project':'New project'}</h2></div><div className="pf-form">
   <label>Name<input value={p.name} maxLength={160} onChange={e=>setP({...p,name:e.target.value})}/></label>
   <label>Status<select value={p.status} onChange={e=>setP({...p,status:e.target.value})}>{['planning','active','paused','completed'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
   <label>Location<input value={p.location} onChange={e=>setP({...p,location:e.target.value})}/></label><label>State<input value={p.state} onChange={e=>setP({...p,state:e.target.value})}/></label>
   <label>Starts<input type="date" value={p.starts} onChange={e=>setP({...p,starts:e.target.value})}/></label><label>Completes<input type="date" value={p.completes} onChange={e=>setP({...p,completes:e.target.value})}/></label>
   <label>Summary<textarea rows={3} maxLength={4000} value={p.summary} onChange={e=>setP({...p,summary:e.target.value})}/></label>
   <label className="pf-check"><input type="checkbox" checked={p.pub} onChange={e=>setP({...p,pub:e.target.checked})}/>Show on the public website</label>
   <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='proj'||p.name.trim().length<2} onClick={saveP}>{rpc.busy==='proj'?'Saving…':'Save project'}</button></div></section>
  <section className="la-card"><div className="la-card-head"><h2>Add a milestone</h2></div><div className="pf-form">
   <label>Project<select value={m.project} onChange={e=>setM({...m,project:e.target.value})}><option value="">Choose…</option>{projects.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
   <label>Title<input value={m.title} maxLength={200} onChange={e=>setM({...m,title:e.target.value})} placeholder="e.g. Perimeter fencing completed"/></label>
   <label>Detail<textarea rows={2} maxLength={2000} value={m.detail} onChange={e=>setM({...m,detail:e.target.value})}/></label>
   <label>Status<select value={m.status} onChange={e=>setM({...m,status:e.target.value})}>{['planned','in_progress','done','delayed'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
   <label>Due<input type="date" value={m.due} onChange={e=>setM({...m,due:e.target.value})}/></label><label>Completed<input type="date" value={m.done} onChange={e=>setM({...m,done:e.target.value})}/></label>
   <label className="pf-check"><input type="checkbox" checked={m.pub} onChange={e=>setM({...m,pub:e.target.checked})}/>Show publicly (investors always see it)</label>
   <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='ms'||!m.project||m.title.trim().length<2} onClick={saveM}>{rpc.busy==='ms'?'Saving…':'Add milestone'}</button></div></section></>}
 </div>;
}
