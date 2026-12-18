import Link from '../../../components/IntentLink';
import type {IntakeRow} from '../inbox/IntakeView';
import CheckActions from './CheckActions';
import {flagText} from './flag-labels';
export type Check={id:string;source:string;source_id:string;verdict:'ok'|'review'|'block';flags:string[];server_summary:{email_verified?:boolean;phone_verified?:boolean}|null;review_decision:'genuine'|'fake'|null;created_at:string};
const sourceLabel:Record<string,string>={account:'New account',application:'Application',enquiry:'Enquiry',inspection:'Inspection',newsletter:'Newsletter',support:'Support'};
const when=(iso:string)=>new Date(iso).toLocaleString('en-NG',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Africa/Lagos'});
export default function ChecksView({rows,byKey,show,error}:{rows:Check[];byKey:Record<string,IntakeRow>;show:string;error?:'missing'|'failed'}){
 const shown=rows.filter(r=>show==='all'||(show==='fake'?r.review_decision==='fake':!r.review_decision));
 const missing=error==='missing';
 const lookup=(k:string)=>byKey[k];
 return <main className="la-page">
  <header className="la-page-head"><div><small>Customers</small><h1>Suspicious entries</h1><p>Forms now refuse clearly fake details (keyboard typing such as “dadada” or “cvsvf”, single-word names, throwaway inboxes, impossible phone numbers). Entries that got through but still look doubtful are listed here so you can mark them genuine or fake. Nothing is deleted.</p></div></header>
  <div className="la-kpis">
   <div className="la-kpi"><small>Waiting for a decision</small><strong>{rows.filter(r=>!r.review_decision).length}</strong></div>
   <div className="la-kpi"><small>Would be refused today</small><strong>{rows.filter(r=>r.verdict==='block').length}</strong></div>
   <div className="la-kpi"><small>Marked fake</small><strong>{rows.filter(r=>r.review_decision==='fake').length}</strong></div>
   <div className="la-kpi"><small>Marked genuine</small><strong>{rows.filter(r=>r.review_decision==='genuine').length}</strong></div>
  </div>
  <nav className="la-chips" aria-label="Filter">{[['open','Waiting'],['fake','Marked fake'],['all','All']].map(([k,n])=><Link key={k} href={'/admin/checks?show='+k} aria-current={show===k?'page':undefined}>{n}</Link>)}</nav>
  {missing?<p className="la-alert" role="alert">This list needs its database update, which has not been added yet.</p>:error?<p className="la-alert" role="alert">This list could not be loaded. Your account may need management access.</p>:
  !shown.length?<div className="la-card la-empty">Nothing suspicious in this view.</div>:
  <div className="la-table-wrap"><table className="la-table">
   <thead><tr><th scope="col">Received</th><th scope="col">Type</th><th scope="col">From</th><th scope="col">Why it looks wrong</th><th scope="col">Decision</th></tr></thead>
   <tbody>{shown.map(r=>{const item=lookup(r.source+':'+r.source_id);return <tr key={r.id}>
    <td data-label="Received">{when(item?.received_at||r.created_at)}</td>
    <td data-label="Type"><span className={'la-kind la-kind-'+r.source}>{sourceLabel[r.source]||r.source}</span>{r.verdict==='block'&&<small className="la-check-strong">Would be refused now</small>}</td>
    <td data-label="From">{item?.customer_id?<Link href={'/admin/customers/'+item.customer_id}><strong>{item.name||item.email||'Customer'}</strong></Link>:<strong>{item?.name||item?.email||'Visitor'}</strong>}<small>{item?.email||''}</small>{item?.summary&&<small className="la-check-summary">{item.summary.slice(0,140)}</small>}</td>
    <td data-label="Why"><ul className="la-check-flags">{r.flags.map(f=><li key={f}>{flagText(f)}</li>)}</ul>{r.server_summary&&<small>{r.server_summary.email_verified?'Email confirmed with a code':'Email not confirmed'}{' · '}{r.server_summary.phone_verified?'Phone confirmed with a code':'Phone not confirmed'}</small>}</td>
    <td data-label="Decision"><CheckActions id={r.id} decision={r.review_decision}/></td>
   </tr>})}</tbody></table></div>}
  <p className="la-note">These checks catch typing patterns. They cannot prove who someone is: use the code confirmation (email or SMS) and the ID check (KYC) for that.</p>
 </main>;
}
