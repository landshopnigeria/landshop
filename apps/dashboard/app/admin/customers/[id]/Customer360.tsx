'use client';
import {useState} from 'react';
import Link from '../../../../components/IntentLink';
import {useRpc} from '../../platform/useRpc';
import Feedback from '../../platform/Feedback';
import CustomerCorrections from './CustomerCorrections';
import {naira,date,dateTime,label} from '../../platform/format';
/**
 * Customer 360 (owner directive 17 Dec 2026): one view of a customer's identity, referral position,
 * KYC, applications, investments, payments, rewards, documents, support and activity.
 * Read from landshop_admin_customer_360, which masks personal data without the sensitive permission
 * and records every view in the audit trail.
 */
type Any=Record<string,any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export default function Customer360({id,c}:{id:string;c:Any}){
 const p=c.profile||{},ref=c.referral,can=c.can||{},a=c.address||{};
 const rpc=useRpc();const [edit,setEdit]=useState(false);
 const [f,setF]=useState({name:p.full_name||'',phone:p.phone||'',dob:p.date_of_birth||'',gender:p.gender||'',nat:p.nationality||'',country:a.country||'Nigeria',state:a.state||'',lga:a.lga||'',town:a.town||'',village:a.village||'',street:a.street||'',reason:''});
 const save=async()=>{const ok=await rpc.run('edit','landshop_admin_update_customer',{p_customer:id,p_full_name:f.name.trim(),p_phone:f.phone.trim()||null,p_date_of_birth:f.dob||null,p_gender:f.gender||null,p_nationality:f.nat.trim()||null,p_country:f.country.trim()||null,p_state:f.state.trim()||null,p_lga:f.lga.trim()||null,p_town:f.town.trim()||null,p_village:f.village.trim()||null,p_street:f.street.trim()||null,p_reason:f.reason.trim()},'Customer details corrected. The previous values are kept in the audit trail.');if(ok!==null)setEdit(false)};
 const inv=(c.investments||[]) as Any[],pays=(c.payments||[]) as Any[];
 const invested=inv.filter(i=>i.status!=='cancelled').reduce((s,i)=>s+Number(i.principal_kobo),0),paid=inv.reduce((s,i)=>s+Number(i.paid_kobo),0);
 const dl=(rows:[string,unknown][])=><dl>{rows.map(([k,v])=><div key={k} style={{display:'contents'}}><dt>{k}</dt><dd>{v==null||v===''?'—':String(v)}</dd></div>)}</dl>;
 return <section className="la-page" aria-label="Customer 360">
  <header className="la-page-head"><div><small>Customer 360</small><h1>{p.full_name||'Name not given'}</h1>
   <p>{ref&&<span className="pf-tag">{ref.code}</span>} {ref?.customer_ref} · joined {date(c.joined_at)} · <span className={'la-pill la-pill-'+(p.kyc_status==='approved'?'verified':p.kyc_status==='rejected'?'rejected':'pending')}>KYC {label(p.kyc_status||'not started')}</span> <span className="la-pill la-pill-review">{label(c.account_state)}</span></p></div>
   <div className="pf-actions">{can.edit&&<button type="button" className="la-btn la-btn-ghost" onClick={()=>setEdit(!edit)}>{edit?'Close':'Correct details'}</button>}{ref&&<Link className="la-btn la-btn-ghost" href="/admin/referrals/network">Referral network</Link>}</div></header>
  {!can.sensitive&&<p className="la-note">Email, phone, date of birth and address are masked. They need the “view sensitive customer data” permission.</p>}
  <Feedback error={rpc.error} notice={rpc.notice}/>
  {edit&&<div className="la-card"><div className="pf-form pf-form-2">
   {([['name','Full name'],['phone','Phone'],['dob','Date of birth','date'],['nat','Nationality'],['country','Country'],['state','State'],['lga','LGA'],['town','Town / city'],['village','Village / community'],['street','Street address']] as [keyof typeof f,string,string?][]).map(([k,l,t])=><label key={k}>{l}<input type={t||'text'} value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}
   <label>Gender<select value={f.gender} onChange={e=>setF({...f,gender:e.target.value})}><option value="">Not stated</option><option value="female">Female</option><option value="male">Male</option></select></label>
   <label className="pf-wide">Reason for the correction (kept permanently)<textarea rows={2} maxLength={500} value={f.reason} onChange={e=>setF({...f,reason:e.target.value})}/></label>
   <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='edit'||f.reason.trim().length<10||f.name.trim().length<2} onClick={save}>{rpc.busy==='edit'?'Saving…':'Save correction'}</button></div></div>}
  <CustomerCorrections id={id} applications={c.applications||[]} accountState={c.account_state||'active'} can={can}/>
  <div className="pf-360">
   <article className="la-card"><h2>Identity</h2>{dl([['Email',c.email],['Email verified',c.email_verified_at?date(c.email_verified_at):'No'],['Phone',p.phone],['Date of birth',p.date_of_birth],['Gender',label(p.gender)],['Nationality',p.nationality],['Username',p.username],['Last sign-in',dateTime(c.last_login)],['Address',[a.street,a.village,a.town,a.lga,a.state,a.country].filter(Boolean).join(', ')]])}</article>
   <article className="la-card"><h2>Referral</h2>{ref?dl([['Code',ref.code],['Customer ID',ref.customer_ref],['Previous code',ref.legacy_code],['Upline',ref.upline?ref.upline.code+' · '+ref.upline.name:'None'],['Direct referrals',ref.direct_count],['Issued',date(ref.issued_at)],['Upline changes',(ref.history||[]).filter((h:Any)=>h.old).length]]):<p className="la-note">No referral number (staff account or not yet issued).</p>}
    {(ref?.history||[]).filter((h:Any)=>h.old).map((h:Any,i:number)=><p key={i} className="la-note">{date(h.at)}: {h.old} → {h.new}. {h.reason}</p>)}</article>
   <article className="la-card"><h2>Money</h2>{c.investments==null?<p className="la-note">Investment figures need the “view investments” permission.</p>:dl([['Invested',naira(invested)],['Paid',naira(paid)],['Outstanding',naira(Math.max(invested-paid,0))],['Investments',inv.length],['Reward wallet',c.wallet?naira(c.wallet.available_kobo)+' available, '+naira(c.wallet.pending_kobo)+' pending':'—']])}</article>
  </div>
  <div className="pf-360">
   <article className="la-card"><h2>KYC</h2>{(c.kyc||[]).length?<ol className="la-timeline">{c.kyc.map((k:Any)=><li key={k.id}><strong>{label(k.kind)} · {label(k.status)}</strong><small>Submitted {date(k.submitted_at)}{k.reviewed_at?' · reviewed '+date(k.reviewed_at)+(k.reviewer?' by '+k.reviewer:''):''}{k.reason?' · '+k.reason:''}{k.id_type?' · '+k.id_type+' '+(k.id_number||''):''}</small><Link href={'/admin/kyc/'+k.id}>Open review →</Link></li>)}</ol>:<p className="la-note">No KYC submitted.</p>}</article>
   <article className="la-card"><h2>Applications</h2>{(c.applications||[]).length?<ul className="la-plain pf-list">{c.applications.map((x:Any)=><li key={x.id}><Link href={'/admin/applications/'+x.id}>{x.reference||x.id.slice(0,8)} · {label(x.kind)}</Link> <span className={'la-pill la-pill-'+x.status}>{label(x.status)}</span><small>{date(x.created_at)}{x.reviewer?' · reviewer '+x.reviewer:''}</small></li>)}</ul>:<p className="la-note">No applications.</p>}</article>
   <article className="la-card"><h2>Investments & payments</h2>{inv.length?<ul className="la-plain pf-list">{inv.map(i=><li key={i.id}><strong>{i.reference}</strong> {i.name} <span className="la-pill la-pill-review">{label(i.status)}</span><small>{naira(i.paid_kobo)} of {naira(i.principal_kobo)} paid · started {date(i.start_date)}</small></li>)}</ul>:<p className="la-note">No investments.</p>}
    {pays.slice(0,6).map(x=><p key={x.id} className="la-note">{date(x.paid_at)} · {naira(x.amount_kobo)} · {label(x.method)} · {x.reference}{x.reversed?' (reversed)':''}</p>)}
    {can.investments&&<Link href="/admin/investments">Manage investments →</Link>}</article>
  </div>
  <div className="pf-360">
   <article className="la-card"><h2>Documents</h2>{(c.documents||[]).length?<ul className="la-plain pf-list">{c.documents.map((d:Any)=><li key={d.id}>{label(d.type)} · {d.name} <span className={'la-pill la-pill-'+(d.status==='verified'?'verified':d.status==='rejected'?'rejected':'pending')}>{label(d.status)}</span><small>{date(d.at)}</small></li>)}</ul>:<p className="la-note">No portal uploads.</p>}{can.documents&&<Link href="/admin/documents">Review documents →</Link>}</article>
   <article className="la-card"><h2>Rewards</h2>{(c.rewards||[]).length?<ul className="la-plain pf-list">{c.rewards.map((r:Any)=><li key={r.id}>{naira(r.amount_kobo)} · {r.description||'Referral reward'} <span className="la-pill la-pill-review">{label(r.status)}</span><small>{date(r.at)}</small></li>)}</ul>:<p className="la-note">No rewards.</p>}</article>
   <article className="la-card"><h2>Support & activity</h2>{(c.support||[]).map((t:Any)=><p key={t.id} className="la-note"><Link href={'/admin/support/'+t.id}>{t.number}</Link> {t.subject} · {label(t.status)}</p>)}
    <ol className="la-timeline">{(c.activity||[]).slice(0,12).map((e:Any,i:number)=><li key={i}><strong>{label(String(e.type).replace(/\./g,' '))}</strong><small>{dateTime(e.at)}{e.actor?' · '+e.actor:''}</small></li>)}</ol></article>
  </div>
 </section>;
}
