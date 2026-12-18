import Link from '../../../components/IntentLink';
import AdminIcon from '../AdminIcon';
import {naira,date,label} from '../platform/format';
/** Customer list on the platform read model: permanent LSP codes, KYC, application and investment filters, masked contact data without permission. */
export type SearchRow={user_id:string;name:string|null;email:string;phone:string|null;code:string;customer_ref:string|null;legacy_code:string|null;joined_at:string;last_login:string|null;email_verified:boolean;kyc:string|null;account_state:string;state:string|null;lga:string|null;latest_application:string|null;applications:number;invested_kobo:number;investment_status:string|null;direct_referrals:number};
export type Filters={q:string;kyc:string;app:string;invest:string;state:string;from:string;to:string;page:number};
export default function PlatformCustomers({rows,total,f}:{rows:SearchRow[];total:number;f:Filters}){
 const qs=(o:Partial<Filters>)=>'/admin/customers?'+new URLSearchParams(Object.entries({...f,...o}).filter(([,v])=>v!==''&&v!==0&&v!==undefined).map(([k,v])=>[k,String(v)])).toString();
 const pages=Math.max(1,Math.ceil(total/50));
 return <main className="la-page">
  <header className="la-page-head"><div><small>Customers</small><h1>Customer records</h1><p>Every customer with their permanent referral code, verification, applications and investments. Open a customer for the full Customer 360 view.</p></div><Link className="la-btn la-btn-orange" href="/admin/exports">Export customers</Link></header>
  <form className="la-card pf-form pf-form-2" role="search">
   <label>Search<input name="q" type="search" defaultValue={f.q} maxLength={160} placeholder="Name, email, phone, LSP code, customer ID"/></label>
   <label>KYC<select name="kyc" defaultValue={f.kyc}><option value="">Any</option>{['approved','pending','rejected','not_started'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
   <label>Latest application<select name="app" defaultValue={f.app}><option value="">Any</option>{['draft','submitted','review','info_required','approved','rejected','cancelled','completed'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
   <label>Investment<select name="invest" defaultValue={f.invest}><option value="">Any</option><option value="none">No investment</option>{['active','completed','defaulted','cancelled','pending'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
   <label>State<input name="state" defaultValue={f.state} maxLength={60} placeholder="e.g. Oyo"/></label>
   <label>Joined from<input name="from" type="date" defaultValue={f.from}/></label>
   <label>Joined to<input name="to" type="date" defaultValue={f.to}/></label>
   <div className="pf-actions"><button className="la-btn la-btn-green" type="submit">Apply filters</button><Link className="la-btn la-btn-ghost" href="/admin/customers">Clear</Link></div>
  </form>
  {!rows.length?<div className="la-card la-empty">No customers match these filters.</div>:
  <div className="la-table-wrap"><table className="la-table">
   <thead><tr><th scope="col">Code</th><th scope="col">Customer</th><th scope="col">Location</th><th scope="col">Joined</th><th scope="col">KYC</th><th scope="col">Applications</th><th scope="col">Invested</th><th scope="col">Referrals</th><th scope="col"><span className="la-visually-hidden">Open</span></th></tr></thead>
   <tbody>{rows.map(c=><tr key={c.user_id}>
    <td data-label="Code"><strong>{c.code}</strong><small>{c.customer_ref}{c.legacy_code?' · was '+c.legacy_code:''}</small></td>
    <td data-label="Customer"><strong>{c.name||'Name not given'}</strong><small>{c.email}{c.phone?' · '+c.phone:''}</small></td>
    <td data-label="Location">{[c.lga,c.state].filter(Boolean).join(', ')||'—'}</td>
    <td data-label="Joined">{date(c.joined_at)}<small>{c.email_verified?'Email verified':'Email not verified'}</small></td>
    <td data-label="KYC"><span className={'la-pill la-pill-'+(c.kyc==='approved'?'verified':c.kyc==='rejected'?'rejected':'pending')}>{label(c.kyc||'not started')}</span></td>
    <td data-label="Applications">{c.applications}{c.latest_application&&<small>Latest: {label(c.latest_application)}</small>}</td>
    <td data-label="Invested">{c.invested_kobo?naira(c.invested_kobo):'—'}{c.investment_status&&<small>{c.investment_status.split(',').map(label).join(', ')}</small>}</td>
    <td data-label="Referrals">{c.direct_referrals}</td>
    <td><Link href={'/admin/customers/'+c.user_id} className="la-row-link">Open <AdminIcon name="arrow" size={14}/></Link></td>
   </tr>)}</tbody></table></div>}
  <div className="pf-actions"><span className="la-note">{total} customers · page {f.page} of {pages}</span>{f.page>1&&<Link className="la-btn la-btn-ghost" href={qs({page:f.page-1})}>Previous</Link>}{f.page<pages&&<Link className="la-btn la-btn-ghost" href={qs({page:f.page+1})}>Next</Link>}</div>
  <p className="la-note">Personal data is for Landshop customer service only. Contact details are masked for accounts without the sensitive-data permission.</p>
 </main>;
}
