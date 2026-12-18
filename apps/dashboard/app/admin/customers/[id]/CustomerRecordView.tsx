import Link from '../../../../components/IntentLink';
import {groupAnswers,naira,when,formatValue,humanize,type CustomerRecord} from '../../../../lib/customer-record';
import OpenDocument from './OpenDocument';
import AdminIcon from '../../AdminIcon';

const pill=(s:string|null|undefined)=><span className={'la-pill la-pill-'+(s||'none').split(/[_ ]/)[0]}>{(s||'not started').replaceAll('_',' ')}</span>;

/** Owner request 17 Dec 2026: everything one customer has sent Landshop, on one page. */
export default function CustomerRecordView({id,r}:{id:string;r:CustomerRecord}){
 const name=r.profile?.full_name||String(r.account?.metadata?.full_name||'')||'Name not given';
 const submitted=r.applications.filter(a=>a.status!=='draft');
 const paid=r.payments.filter(p=>['success','verified','paid'].includes(p.status)).reduce((n,p)=>n+p.amount_kobo,0);
 const counts:[string,number,string][]=[
  ['Applications',r.applications.length,'#applications'],['Documents',r.applications.reduce((n,a)=>n+a.documents.length,0)+r.kyc.reduce((n,k)=>n+k.documents.length,0),'#documents'],
  ['Payments',r.payments.length,'#payments'],['Referrals',r.referral.referees.length,'#referrals'],
  ['Enquiries',r.enquiries.length,'#enquiries'],['Inspections',r.inspections.length,'#inspections'],['Support',r.support.length,'#support']];
 const timeline=[
  r.account&&{at:r.account.created_at,text:'Created a Landshop account'},
  ...r.applications.map(a=>({at:a.created_at,text:(a.status==='draft'?'Started ':'Submitted ')+groupAnswers(a.kind,a.answers).title.toLowerCase()})),
  ...r.kyc.map(k=>({at:k.created_at,text:'Sent an ID check ('+k.kind+')'})),
  ...r.payments.map(p=>({at:p.created_at,text:'Payment of '+naira(p.amount_kobo)+' ('+p.status+')'})),
  ...r.enquiries.map(q=>({at:q.created_at,text:'Sent an enquiry: '+(q.topic||'general')})),
  ...r.inspections.map(i=>({at:i.created_at,text:'Booked an inspection'+(i.property?' at '+i.property:'')})),
  ...r.support.map(t=>({at:t.created_at,text:'Opened support ticket '+(t.number||t.subject)})),
  ...r.referral.referees.map(x=>({at:x.at,text:(x.name||'Someone')+' joined with their referral link'})),
  ...r.messages.map(m=>({at:m.at,text:'Automatic message: '+m.event.replaceAll('_',' ')})),
 ].filter(Boolean).sort((a,b)=>+new Date(b!.at)-+new Date(a!.at)) as {at:string;text:string}[];
 return <main className="la-page la-record">
  <Link href="/admin/customers" className="la-back">← All customers</Link>
  <header className="la-record-head la-card">
   <span className="la-initial la-record-avatar" aria-hidden="true">{name.slice(0,1).toUpperCase()}</span>
   <div className="la-record-id">
    <small>Customer record</small><h1>{name}</h1>
    <p>{r.account?.email||'No email'}{r.profile?.display_username?' · @'+r.profile.display_username:''}{(r.profile?.phone||r.account?.phone)?' · '+(r.profile?.phone||r.account?.phone):''}</p>
    <p className="la-record-meta">Joined {when(r.account?.created_at||r.profile?.created_at)} · Last sign-in {when(r.account?.last_sign_in_at,true)} · Email {r.account?.email_confirmed_at?'confirmed':'not confirmed'} · ID check {pill(r.profile?.kyc_status)}{r.account_control?<> · Account {pill(r.account_control.state)}</>:null}</p>
   </div>
   <div className="la-record-actions">
    {r.account?.email&&<a className="la-btn la-btn-orange" href={'mailto:'+r.account.email}>Email customer</a>}
    {(r.profile?.phone||r.account?.phone)&&<a className="la-btn la-btn-ghost" href={'tel:'+(r.profile?.phone||r.account?.phone)}>Call</a>}
   </div>
  </header>
  <nav className="la-chips" aria-label="Jump to a section">{counts.map(([n,v,h])=><a key={n} href={h}>{n}<strong>{v}</strong></a>)}</nav>
  <div className="la-kpis la-record-kpis">
   <div className="la-kpi"><small>Applications submitted</small><strong>{submitted.length}</strong></div>
   <div className="la-kpi"><small>Paid so far</small><strong>{naira(paid)}</strong></div>
   <div className="la-kpi"><small>Referral earnings</small><strong>{naira(r.referral.wallet?.lifetime_earned_kobo||0)}</strong></div>
   <div className="la-kpi"><small>Referral code</small><strong>{r.referral.code||'—'}</strong></div>
  </div>

  <div className="la-record-grid">
   <div className="la-record-main">
    <section className="la-card" id="applications"><div className="la-card-head"><h2>Applications and form answers</h2><span>{r.applications.length}</span></div>
     {!r.applications.length?<p className="la-empty">No application started yet.</p>:r.applications.map(a=>{const g=groupAnswers(a.kind,a.answers);return <details key={a.id} className="la-record-app" open={a===r.applications[0]}>
      <summary><strong>{g.title}</strong>{pill(a.status)}<small>{when(a.created_at,true)}</small><Link href={'/admin/applications/'+a.id} className="la-row-link">Review <AdminIcon name="arrow" size={14}/></Link></summary>
      {g.groups.map(s=><div key={s.name} className="la-answers"><h3>{s.name}</h3><dl>{s.rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>)}
      {!!a.documents.length&&<div className="la-answers" id="documents"><h3>Uploaded documents</h3><ul className="la-docs">{a.documents.map(d=><li key={d.id}><span>{humanize(d.type)}</span><small>{when(d.created_at)}</small><OpenDocument kind="application" id={d.id}/></li>)}</ul></div>}
      {!!a.events.length&&<ol className="la-timeline la-mini">{a.events.map((e,i)=><li key={i}><b>{e.action.replaceAll('_',' ')}</b> <small>{when(e.at,true)}</small></li>)}</ol>}
     </details>})}
    </section>

    <section className="la-card" id="kyc"><div className="la-card-head"><h2>ID checks (KYC)</h2><span>{r.kyc.length}</span></div>
     {!r.kyc.length?<p className="la-empty">No ID check sent yet.</p>:r.kyc.map(k=><div key={k.id} className="la-record-item">
      <p><strong>{k.kind}</strong> {pill(k.status)} <small>{when(k.created_at,true)}</small> <Link href={'/admin/kyc/'+k.id} className="la-row-link">Review <AdminIcon name="arrow" size={14}/></Link></p>
      {k.metadata&&Object.keys(k.metadata).length>0&&<dl className="la-answers-inline">{Object.entries(k.metadata).map(([key,v])=><div key={key}><dt>{humanize(key)}</dt><dd>{formatValue(v)}</dd></div>)}</dl>}
      {!!k.documents.length&&<ul className="la-docs">{k.documents.map(d=><li key={d.id}><span>{humanize(d.type)}</span><small>{when(d.created_at)}</small><OpenDocument kind="kyc" id={d.id}/></li>)}</ul>}
      {k.decisions.map((d,i)=><p key={i} className="la-note">{d.from} → {d.to}{d.reason?': '+d.reason:''} ({when(d.at)})</p>)}
     </div>)}
    </section>

    <section className="la-card" id="payments"><div className="la-card-head"><h2>Payments</h2><span>{r.payments.length}</span></div>
     {!r.payments.length?<p className="la-empty">No payments yet.</p>:<div className="la-table-wrap"><table className="la-table"><thead><tr><th>Date</th><th>Amount</th><th>For</th><th>Reference</th><th>Status</th></tr></thead><tbody>
      {r.payments.map(p=><tr key={p.id}><td data-label="Date">{when(p.created_at,true)}</td><td data-label="Amount"><strong>{naira(p.amount_kobo)}</strong></td><td data-label="For">{p.purpose||'—'}{p.purpose_reference?<small>{p.purpose_reference}</small>:null}</td><td data-label="Reference">{p.reference}<small>{p.provider}</small></td><td data-label="Status">{pill(p.status)}{p.verified_at?<small>verified {when(p.verified_at)}</small>:null}</td></tr>)}
     </tbody></table></div>}
    </section>

    <section className="la-card" id="enquiries"><div className="la-card-head"><h2>Enquiries and contact forms</h2><span>{r.enquiries.length}</span></div>
     {!r.enquiries.length?<p className="la-empty">No enquiries from this email address.</p>:r.enquiries.map(q=><div key={q.id} className="la-record-item"><p><strong>{q.topic||'Enquiry'}</strong>{q.department?' · '+q.department:''} {pill(q.status)} <small>{when(q.created_at,true)}</small></p><blockquote>{q.message}</blockquote></div>)}
    </section>

    <section className="la-card" id="inspections"><div className="la-card-head"><h2>Inspection bookings</h2><span>{r.inspections.length}</span></div>
     {!r.inspections.length?<p className="la-empty">No inspections booked.</p>:r.inspections.map(i=><div key={i.id} className="la-record-item"><p><strong>{i.property||'Property'}</strong> · {i.type||'visit'} · {i.date||'date to agree'} {i.time||''} · {i.attendees||1} people {pill(i.status)}</p>{i.message&&<blockquote>{i.message}</blockquote>}{i.staff_note&&<p className="la-note">Staff note: {i.staff_note}</p>}</div>)}
    </section>

    <section className="la-card" id="support"><div className="la-card-head"><h2>Support tickets</h2><span>{r.support.length}</span></div>
     {!r.support.length?<p className="la-empty">No support tickets.</p>:r.support.map(t=><div key={t.id} className="la-record-item"><p><strong>{t.number?t.number+' · ':''}{t.subject}</strong> {pill(t.status)} <small>{t.priority||''} · {when(t.created_at,true)}</small> <Link href={'/admin/support/'+t.id} className="la-row-link">Open <AdminIcon name="arrow" size={14}/></Link></p>{t.description&&<blockquote>{t.description}</blockquote>}</div>)}
    </section>

    {(r.surveys.length>0||r.comments.length>0)&&<section className="la-card"><div className="la-card-head"><h2>Surveys and comments</h2></div>
     {r.surveys.map((s,i)=><div key={i} className="la-record-item"><p><strong>{s.survey||'Survey'}</strong> <small>{when(s.created_at)}</small></p><dl className="la-answers-inline">{Object.entries(s.answers||{}).map(([k,v])=><div key={k}><dt>{humanize(k)}</dt><dd>{formatValue(v)}</dd></div>)}</dl></div>)}
     {r.comments.map((c,i)=><div key={'c'+i} className="la-record-item"><p><strong>Comment on {c.article}</strong> {pill(c.status)}</p><blockquote>{c.body}</blockquote></div>)}
    </section>}
   </div>

   <aside className="la-record-side">
    <section className="la-card" id="referrals"><div className="la-card-head"><h2>Referrals</h2></div>
     <dl className="la-answers-inline"><div><dt>Code</dt><dd>{r.referral.code||'—'}</dd></div><div><dt>Referred by</dt><dd>{r.referral.referred_by?<Link href={'/admin/customers/'+r.referral.referred_by.id}>{r.referral.referred_by.name||'Customer'}</Link>:'—'}</dd></div>
      <div><dt>Available</dt><dd>{naira(r.referral.wallet?.available_kobo||0)}</dd></div><div><dt>Pending</dt><dd>{naira(r.referral.wallet?.pending_kobo||0)}</dd></div><div><dt>Paid out</dt><dd>{naira(r.referral.wallet?.lifetime_paid_kobo||0)}</dd></div></dl>
     {r.referral.referees.length>0&&<><h3>People they referred</h3><ul className="la-list">{r.referral.referees.map(x=><li key={x.id}><Link href={'/admin/customers/'+x.id}>{x.name||'Customer'}</Link> <small>{when(x.at)}</small></li>)}</ul></>}
     {r.referral.rewards.length>0&&<><h3>Rewards</h3><ul className="la-list">{r.referral.rewards.map((w,i)=><li key={i}>{naira(w.amount_kobo)} {pill(w.status)}<small>{w.description||''}</small></li>)}</ul></>}
    </section>
    <section className="la-card"><div className="la-card-head"><h2>Account and consent</h2></div>
     <dl className="la-answers-inline">
      <div><dt>Newsletter</dt><dd>{r.newsletter?r.newsletter.status+' since '+when(r.newsletter.since):'Not subscribed'}</dd></div>
      <div><dt>Realtor number</dt><dd>{r.realtor?.registration_number?r.realtor.registration_number+(r.realtor.issuing_body?' ('+r.realtor.issuing_body+')':''):'—'}</dd></div>
      <div><dt>Saved properties</dt><dd>{r.saved_properties.length?r.saved_properties.map(s=>s.property).join(', '):'—'}</dd></div>
      <div><dt>Account ID</dt><dd><code>{id}</code></dd></div>
     </dl>
    </section>
    <section className="la-card"><div className="la-card-head"><h2>Activity</h2></div>
     {!timeline.length?<p className="la-empty">No activity yet.</p>:<ol className="la-timeline">{timeline.slice(0,40).map((t,i)=><li key={i}><b>{t.text}</b><small>{when(t.at,true)}</small></li>)}</ol>}
    </section>
   </aside>
  </div>
  <p className="la-note">Personal data is for Landshop customer service only. Every document opened here is logged.</p>
 </main>;
}
