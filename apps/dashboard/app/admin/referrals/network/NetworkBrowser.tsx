'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from '../../../../components/IntentLink';
import {adminBrowserClient} from '../../../../lib/admin-browser';
import {useRpc} from '../../platform/useRpc';
import Feedback from '../../platform/Feedback';
import Unavailable from '../../platform/Unavailable';
import {date,label} from '../../platform/format';
/**
 * Admin referral network: browse any branch page by page, search by code/name/email,
 * move a member to another upline (audited, reason required, cycles refused by the database)
 * and bind the founder account to LSP02.
 */
type Member={number:number;code:string;kind:string;name:string;photo_path:string|null;joined_at:string;status:string;direct_count:number;user_id:string|null;customer_ref:string|null;legacy_code:string|null;parent_number:number|null;email:string|null;phone:string|null};
type Page={rows:Member[];has_more:boolean};
export default function NetworkBrowser({ready,error,team,can}:{ready:boolean;error:string;team:{user_id:string;full_name:string}[];can:{reassign:boolean;sensitive:boolean;founder:boolean}}){
 const [trail,setTrail]=useState<Member[]>([]),[rows,setRows]=useState<Member[]>([]),[more,setMore]=useState(false),[loading,setLoading]=useState(false),[loadErr,setLoadErr]=useState('');
 const [query,setQuery]=useState(''),[search,setSearch]=useState(''),[selected,setSelected]=useState<Member|null>(null);
 const [target,setTarget]=useState(''),[reason,setReason]=useState(''),[founder,setFounder]=useState(''),[founderReason,setFounderReason]=useState('');
 const rpc=useRpc();
 const parent=trail.at(-1)?.number??null;
 const load=useCallback(async(after:number|null)=>{setLoading(true);setLoadErr('');
  const {data,error:e}=await adminBrowserClient().rpc('landshop_admin_referral_children',{p_parent:search?null:parent,p_after:after,p_search:search,p_limit:50});
  setLoading(false);if(e){setLoadErr(e.message);return}
  const page=data as Page;setRows(r=>after?[...r,...page.rows]:page.rows);setMore(page.has_more)},[parent,search]);
 useEffect(()=>{if(ready)load(null)},[load,ready]);
 if(!ready)return <Unavailable what="The referral network" error={error}/>;
 const open=(m:Member)=>{setSearch('');setQuery('');setTrail(t=>{const i=t.findIndex(x=>x.number===m.number);return i>=0?t.slice(0,i+1):[...t,m]});setSelected(m)};
 const reassign=async()=>{if(!selected)return;const n=Number(target.trim().toUpperCase().replace(/^LSP/,''));
  if(!Number.isInteger(n)||n<1){rpc.setError('Enter the new upline code, for example LSP07.');return}
  const ok=await rpc.run('reassign','landshop_admin_referral_reassign',{p_child:selected.number,p_new_parent:n,p_reason:reason.trim()},selected.code+' now sits under LSP'+String(n).padStart(2,'0')+'. The change is recorded in the referral history.',false);
  if(ok!==null){setTarget('');setReason('');setSelected({...selected,parent_number:n});load(null)}};
 const bind=async()=>{const ok=await rpc.run('founder','landshop_admin_bind_founder',{p_user:founder,p_reason:founderReason.trim()},'LSP02 is now bound to the founder account.',false);if(ok!==null){setFounder('');setFounderReason('');load(null)}};
 return <div className="pf-split">
  <section className="la-card">
   <form className="la-toolbar" role="search" onSubmit={e=>{e.preventDefault();setSearch(query.trim());setSelected(null)}}>
    <label className="la-visually-hidden" htmlFor="net-q">Search the network</label>
    <input id="net-q" type="search" maxLength={120} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Code (LSP07), customer ID, old code, name or email"/>
    <button type="submit" className="la-btn la-btn-green">Search</button>
    {(search||trail.length>0)&&<button type="button" className="la-btn la-btn-ghost" onClick={()=>{setSearch('');setQuery('');setTrail([]);setSelected(null)}}>Back to LSP01</button>}
   </form>
   <nav className="pf-trail" aria-label="Branch path"><button type="button" onClick={()=>{setTrail([]);setSearch('')}}>Top</button>{trail.map(m=><span key={m.number}> / <button type="button" onClick={()=>open(m)}>{m.code}</button></span>)}{search&&<span> / results for “{search}”</span>}</nav>
   {loadErr&&<p className="la-alert" role="alert">{loadErr}</p>}
   <ul className="pf-members">{rows.map(m=><li key={m.number} className={selected?.number===m.number?'on':''}>
    <button type="button" className="pf-member" onClick={()=>setSelected(m)}><span className="la-initial">{m.name.slice(0,1)}</span>
     <span><strong>{m.code} · {m.name}</strong><small>{m.customer_ref||label(m.kind)}{m.legacy_code?' · was '+m.legacy_code:''} · joined {date(m.joined_at)}</small></span>
     <span className={'la-pill la-pill-'+(m.status==='active'?'approved':m.status==='suspended'?'rejected':'pending')}>{label(m.status)}</span></button>
    {m.direct_count>0&&<button type="button" className="la-btn la-btn-ghost pf-open" onClick={()=>open(m)} aria-label={'Open '+m.direct_count+' direct referrals of '+m.code}>{m.direct_count} below →</button>}
   </li>)}</ul>
   {loading&&<p className="la-note">Loading…</p>}
   {!loading&&!rows.length&&!loadErr&&<p className="la-note">{search?'No member matches that search.':'Nobody sits directly under this account yet.'}</p>}
   {more&&!loading&&<button type="button" className="la-btn la-btn-ghost" onClick={()=>load(rows.at(-1)?.number??null)}>Load more</button>}
  </section>
  <aside className="la-stack">
   <section className="la-card">{selected?<>
    <div className="la-card-head"><h2>{selected.code}</h2>{selected.user_id&&<Link href={'/admin/customers/'+selected.user_id}>Customer 360 →</Link>}</div>
    <dl className="la-fields">{[['Name',selected.name],['Customer ID',selected.customer_ref],['Previous code',selected.legacy_code],['Account type',label(selected.kind)],['Status',label(selected.status)],['Upline',selected.parent_number?'LSP'+String(selected.parent_number).padStart(2,'0'):'None (root)'],['Direct referrals',String(selected.direct_count)],['Joined',date(selected.joined_at)],
     ...(can.sensitive?[['Email',selected.email],['Phone',selected.phone]]:[])].map(([k,v])=><div key={String(k)}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>
    {!can.sensitive&&<p className="la-note">Email and phone are hidden. They need the “view sensitive customer data” permission.</p>}
    {can.reassign&&selected.kind==='customer'&&<div className="la-confirm"><h3>Move to another upline</h3>
     <p className="la-note">Use only to correct a proven mistake. The customer keeps their own code; the old and new upline and your reason are kept permanently.</p>
     <label htmlFor="new-up">New upline code</label><input id="new-up" value={target} onChange={e=>setTarget(e.target.value)} placeholder="LSP07"/>
     <label htmlFor="why-up">Reason (at least 15 characters)</label><textarea id="why-up" rows={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>
     <button type="button" className="la-btn la-btn-orange" disabled={!!rpc.busy||reason.trim().length<15||!target.trim()} onClick={reassign}>{rpc.busy==='reassign'?'Saving…':'Move member'}</button></div>}
    {selected.kind==='founder'&&!selected.user_id&&can.founder&&<div className="la-confirm"><h3>Bind the founder account</h3>
     <p className="la-note">LSP02 is reserved. Choose the founder’s staff account. This can be done once and is recorded.</p>
     <label htmlFor="founder">Founder account</label><select id="founder" value={founder} onChange={e=>setFounder(e.target.value)}><option value="">Choose…</option>{team.map(t=><option key={t.user_id} value={t.user_id}>{t.full_name}</option>)}</select>
     <label htmlFor="why-f">Reason</label><textarea id="why-f" rows={2} maxLength={500} value={founderReason} onChange={e=>setFounderReason(e.target.value)}/>
     <button type="button" className="la-btn la-btn-orange" disabled={!!rpc.busy||!founder||founderReason.trim().length<10} onClick={bind}>{rpc.busy==='founder'?'Saving…':'Bind LSP02'}</button></div>}
    <Feedback error={rpc.error} notice={rpc.notice}/>
   </>:<><h2>Member details</h2><p className="la-note">Select a member to see their code, upline and status. Use “below →” to open their branch; the network has no depth limit.</p></>}</section>
  </aside>
 </div>;
}
