import Link from '../../../components/IntentLink';
import AdminIcon from '../AdminIcon';
export type IntakeRow={kind:string;item_id:string;received_at:string;customer_id:string|null;name:string|null;email:string|null;summary:string;status:string};
export const intakeKinds:[string,string][]=[['','Everything'],['account','New accounts'],['application','Applications'],['kyc','ID checks'],['payment','Payments'],['enquiry','Enquiries'],['inspection','Inspections'],['support','Support'],['newsletter','Newsletter'],['survey','Surveys'],['comment','Comments']];
const label:Record<string,string>={account:'New account',application:'Application',kyc:'ID check',payment:'Payment',enquiry:'Enquiry',inspection:'Inspection',support:'Support',newsletter:'Newsletter',survey:'Survey',comment:'Comment'};
const open:Record<string,(r:IntakeRow)=>string>={application:r=>'/admin/applications/'+r.item_id,kyc:r=>'/admin/kyc/'+r.item_id,support:r=>'/admin/support/'+r.item_id,enquiry:()=>'/admin/enquiries',inspection:()=>'/admin/properties/inspections',newsletter:()=>'/admin/newsletter',comment:()=>'/admin/comments',survey:()=>'/admin/surveys'};
const when=(iso:string)=>new Date(iso).toLocaleString('en-NG',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Africa/Lagos'});

/** Owner request 17 Dec 2026: one list of everything customers send, newest first. */
export default function IntakeView({rows,kind,q,error,suspicious={}}:{rows:IntakeRow[];kind:string;q:string;error?:string;suspicious?:Record<string,string>}){
 const term=q.toLowerCase();
 const shown=rows.filter(r=>(!kind||r.kind===kind)&&(!term||[r.name,r.email,r.summary].some(x=>(x||'').toLowerCase().includes(term))));
 const today=new Date(new Date().toLocaleString('en-US',{timeZone:'Africa/Lagos'})).toDateString();
 const link=(k:string)=>'/admin/inbox?'+new URLSearchParams({...(k?{kind:k}:{}),...(q?{q}:{})}).toString();
 return <main className="la-page">
  <header className="la-page-head"><div><small>Customers</small><h1>Everything received</h1><p>Every account, application, ID check, payment, enquiry, inspection booking, support request, newsletter sign-up, survey answer and comment, newest first. Select a customer to see their whole record.</p></div></header>
  <div className="la-kpis">
   <div className="la-kpi"><small>Received in total</small><strong>{rows.length}</strong></div>
   <div className="la-kpi"><small>Received today</small><strong>{rows.filter(r=>new Date(new Date(r.received_at).toLocaleString('en-US',{timeZone:'Africa/Lagos'})).toDateString()===today).length}</strong></div>
   <div className="la-kpi"><small>Applications</small><strong>{rows.filter(r=>r.kind==='application'&&r.status!=='draft').length}</strong></div>
   <div className="la-kpi"><small>Enquiries</small><strong>{rows.filter(r=>r.kind==='enquiry').length}</strong></div>
  </div>
  <nav className="la-chips" aria-label="Filter by type">{intakeKinds.map(([k,n])=><Link key={n} href={link(k)} aria-current={kind===k?'page':undefined}>{n}<strong>{k?rows.filter(r=>r.kind===k).length:rows.length}</strong></Link>)}</nav>
  <form className="la-toolbar" role="search"><label className="la-visually-hidden" htmlFor="intake-search">Search</label><input id="intake-search" name="q" defaultValue={q} placeholder="Search by name, email or text" type="search"/>{kind&&<input type="hidden" name="kind" value={kind}/>}<button className="la-btn la-btn-green" type="submit">Search</button>{q&&<Link className="la-btn la-btn-ghost" href={link(kind)}>Clear</Link>}</form>
  {error?<p className="la-alert" role="alert">{error}</p>:!shown.length?<div className="la-card la-empty">Nothing received in this view yet.</div>:
  <div className="la-table-wrap"><table className="la-table">
   <thead><tr><th scope="col">Received</th><th scope="col">Type</th><th scope="col">From</th><th scope="col">What they sent</th><th scope="col">Status</th><th scope="col"><span className="la-visually-hidden">Open</span></th></tr></thead>
   <tbody>{shown.map(r=><tr key={r.kind+r.item_id}>
    <td data-label="Received">{when(r.received_at)}</td>
    <td data-label="Type"><span className={'la-kind la-kind-'+r.kind}>{label[r.kind]||r.kind}</span></td>
    <td data-label="From">{r.customer_id?<Link href={'/admin/customers/'+r.customer_id}><strong>{r.name||r.email||'Customer'}</strong></Link>:<strong>{r.name||r.email||'Visitor'}</strong>}<small>{r.email||''}{!r.customer_id?' · no account yet':''}</small>{suspicious[r.kind+':'+r.item_id]&&<Link href="/admin/checks" className={'la-check-badge la-check-'+suspicious[r.kind+':'+r.item_id]}>{suspicious[r.kind+':'+r.item_id]==='fake'?'Marked fake':suspicious[r.kind+':'+r.item_id]==='block'?'Looks fake':'Check details'}</Link>}</td>
    <td data-label="What they sent">{r.summary}</td>
    <td data-label="Status">{r.status?<span className={'la-pill la-pill-'+r.status.split(/[_ ]/)[0]}>{r.status.replaceAll('_',' ')}</span>:'—'}</td>
    <td>{r.customer_id?<Link href={'/admin/customers/'+r.customer_id} className="la-row-link">Customer <AdminIcon name="arrow" size={14}/></Link>:open[r.kind]?<Link href={open[r.kind](r)} className="la-row-link">Open <AdminIcon name="arrow" size={14}/></Link>:null}</td>
   </tr>)}</tbody></table></div>}
  <p className="la-note">Showing {shown.length} of {rows.length}. Visitors who sent a form without an account are linked to a customer automatically once they sign up with the same email.</p>
 </main>;
}
