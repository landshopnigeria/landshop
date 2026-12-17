'use client';
import {useState} from 'react';
import {useRpc} from '../platform/useRpc';
import Feedback from '../platform/Feedback';
import {date,label} from '../platform/format';
type Set={id:string;name:string;category:string;annual_appreciation_pct:number|null;annual_income_yield_pct:number|null;source:string;risk_disclosure:string;effective_from:string;effective_to:string|null;status:string;approved_at:string|null;created_by:string;created_at:string};
const CATS=['land','house','incubate','mortgage','thrift','other'];
const blank={id:'',name:'',category:'land',g:'',y:'',source:'',risk:'Property values can fall as well as rise. Past performance is not a reliable guide to future results. These figures are estimates, not promises, and your signed contract sets the binding terms.',from:new Date().toISOString().slice(0,10),to:''};
export default function AssumptionDesk({sets,me,canManage}:{sets:Set[];me:string;canManage:boolean}){
 const rpc=useRpc();const [f,setF]=useState(blank);
 const save=async()=>{const ok=await rpc.run('save','landshop_admin_save_assumptions',{p_id:f.id||null,p_name:f.name.trim(),p_category:f.category,p_appreciation:f.g===''?null:Number(f.g),p_yield:f.y===''?null:Number(f.y),p_source:f.source.trim(),p_risk:f.risk.trim(),p_from:f.from,p_to:f.to||null},'Draft saved. Another authorised person must approve it before customers see it.');if(ok!==null)setF(blank)};
 const decide=(s:Set,d:string)=>rpc.run(s.id+d,'landshop_admin_decide_assumptions',{p_id:s.id,p_decision:d},d==='approved'?'Approved. Customers with '+s.category+' investments now see estimates from this set.':'Set retired. Customers no longer see estimates from it.');
 return <div className="la-grid-2">
  <section className="la-card la-span-2"><div className="la-card-head"><h2>Assumption sets</h2></div>
   {sets.length?<div className="la-table-wrap"><table className="la-table"><thead><tr><th>Name</th><th>Category</th><th>Appreciation / yr</th><th>Income / yr</th><th>Source</th><th>Effective</th><th>Status</th><th/></tr></thead><tbody>
    {sets.map(s=><tr key={s.id}><td><strong>{s.name}</strong></td><td>{label(s.category)}</td><td>{s.annual_appreciation_pct??'—'}%</td><td>{s.annual_income_yield_pct??'—'}%</td><td><small>{s.source}</small></td><td>{date(s.effective_from)}{s.effective_to?' – '+date(s.effective_to):''}</td>
     <td><span className={'la-pill la-pill-'+(s.status==='approved'?'approved':s.status==='retired'?'rejected':'pending')}>{label(s.status)}</span></td>
     <td className="pf-actions">{canManage&&s.status==='draft'&&<><button type="button" className="la-btn la-btn-ghost" onClick={()=>setF({id:s.id,name:s.name,category:s.category,g:String(s.annual_appreciation_pct??''),y:String(s.annual_income_yield_pct??''),source:s.source,risk:s.risk_disclosure,from:s.effective_from,to:s.effective_to||''})}>Edit</button>
      {s.created_by!==me?<button type="button" className="la-btn la-btn-green" disabled={!!rpc.busy} onClick={()=>decide(s,'approved')}>Approve</button>:<small>Needs a second approver</small>}</>}
      {canManage&&s.status==='approved'&&<button type="button" className="la-btn la-btn-danger" disabled={!!rpc.busy} onClick={()=>decide(s,'retired')}>Retire</button>}</td></tr>)}
   </tbody></table></div>:<p className="la-note">No assumption sets yet.</p>}
   <Feedback error={rpc.error} notice={rpc.notice}/></section>
  {canManage&&<section className="la-card la-span-2"><div className="la-card-head"><h2>{f.id?'Edit draft':'New draft set'}</h2></div>
   <div className="pf-form pf-form-2">
    <label>Name<input value={f.name} maxLength={160} onChange={e=>setF({...f,name:e.target.value})} placeholder="e.g. Ibadan land 2027 base case"/></label>
    <label>Category<select value={f.category} onChange={e=>setF({...f,category:e.target.value})}>{CATS.map(c=><option key={c} value={c}>{label(c)}</option>)}</select></label>
    <label>Yearly appreciation %<input inputMode="decimal" value={f.g} onChange={e=>setF({...f,g:e.target.value})} placeholder="e.g. 8"/></label>
    <label>Yearly income yield % (optional)<input inputMode="decimal" value={f.y} onChange={e=>setF({...f,y:e.target.value})}/></label>
    <label>Effective from<input type="date" value={f.from} onChange={e=>setF({...f,from:e.target.value})}/></label>
    <label>Effective to (optional)<input type="date" value={f.to} onChange={e=>setF({...f,to:e.target.value})}/></label>
    <label className="pf-wide">Source of these figures<textarea rows={2} maxLength={1000} value={f.source} onChange={e=>setF({...f,source:e.target.value})} placeholder="Valuation report, market study or board decision, with date"/></label>
    <label className="pf-wide">Risk disclosure shown to customers<textarea rows={3} maxLength={4000} value={f.risk} onChange={e=>setF({...f,risk:e.target.value})}/></label>
    <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='save'||f.name.trim().length<3||f.source.trim().length<5||f.risk.trim().length<20} onClick={save}>{rpc.busy==='save'?'Saving…':'Save draft'}</button>
   </div></section>}
 </div>;
}
