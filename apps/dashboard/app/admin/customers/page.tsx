import Link from '../../../components/IntentLink';
import {requireLandshopStaff} from '../../../lib/admin-access';
import CustomerExport from './CustomerExport';
import AdminIcon from '../AdminIcon';
import PlatformCustomers,{type SearchRow} from './PlatformCustomers';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Customers | Landshop admin'};
type Customer={id:string;full_name:string|null;email:string|null;phone:string|null;username:string|null;kyc_status:string|null;created_at:string;last_sign_in_at:string|null;applications:number;submitted:number;referrals:number};
const date=(iso:string|null)=>iso?new Date(iso).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'}):'—';
type Params={q?:string;filter?:string;kyc?:string;app?:string;invest?:string;state?:string;from?:string;to?:string;page?:string};
const day=(v?:string)=>v&&/^\d{4}-\d\d-\d\d$/.test(v)?v:'';
export default async function Customers({searchParams}:{searchParams:Promise<Params>}){
 const sp=await searchParams;const {q='',filter=''}=sp;
 const search=q.trim().slice(0,80);
 const {db}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 // Platform read model (LSP codes, filters). Falls back to the earlier list if the update is not live.
 const f={q:search,kyc:sp.kyc||'',app:sp.app||'',invest:sp.invest||'',state:(sp.state||'').slice(0,60),from:day(sp.from),to:day(sp.to),page:Math.max(1,Math.min(1000,Number(sp.page)||1))};
 const platform=await db.rpc('landshop_admin_customer_search',{p_search:f.q,p_kyc:f.kyc||null,p_app_status:f.app||null,p_invest_status:f.invest||null,p_state:f.state||null,p_from:f.from||null,p_to:f.to||null,p_limit:50,p_offset:(f.page-1)*50});
 if(!platform.error&&platform.data)return <PlatformCustomers rows={(platform.data.rows||[]) as SearchRow[]} total={Number(platform.data.total)||0} f={f}/>;
 const {data,error}=await db.rpc('landshop_admin_customers',{p_search:search||null,p_limit:1000});
 const all=(data||[]) as Customer[];
 const rows=filter==='applied'?all.filter(c=>c.submitted>0):filter==='no-application'?all.filter(c=>c.submitted===0):filter==='referrers'?all.filter(c=>c.referrals>0):all;
 const week=Date.now()-7*86400000;
 const stats=[['All customers',all.length,''],['Joined this week',all.filter(c=>new Date(c.created_at).getTime()>=week).length,''],['Submitted an application',all.filter(c=>c.submitted>0).length,'applied'],['Have not applied yet',all.filter(c=>c.submitted===0).length,'no-application'],['Referred someone',all.filter(c=>c.referrals>0).length,'referrers']] as const;
 const link=(f:string)=>'/admin/customers?'+new URLSearchParams({...(search?{q:search}:{}),...(f?{filter:f}:{})}).toString();
 return <main className="la-page">
  <header className="la-page-head"><div><small>Customers</small><h1>Customer records</h1><p>Everyone who has created a Landshop account, with their contact details, applications and referrals.</p></div><CustomerExport rows={rows}/></header>
  <nav className="la-chips" aria-label="Filter customers">{stats.map(([name,value,f])=><Link key={name} href={link(f)} aria-current={filter===f&&(f||name==='All customers')?'page':undefined}>{name}<strong>{value}</strong></Link>)}</nav>
  <form className="la-toolbar" role="search"><label className="la-visually-hidden" htmlFor="customer-search">Search customers</label><input id="customer-search" name="q" defaultValue={search} placeholder="Search by name, email or phone" type="search"/>{filter&&<input type="hidden" name="filter" value={filter}/>}<button className="la-btn la-btn-green" type="submit">Search</button>{search&&<Link href={link(filter)} className="la-btn la-btn-ghost">Clear</Link>}</form>
  {error?<p className="la-alert" role="alert">Customer records could not be loaded. Your account may need management access.</p>:!rows.length?<div className="la-card la-empty">No customers match this view.</div>:
  <div className="la-table-wrap"><table className="la-table">
   <thead><tr><th scope="col">Customer</th><th scope="col">Phone</th><th scope="col">Joined</th><th scope="col">Last sign-in</th><th scope="col">Applications</th><th scope="col">Referrals</th><th scope="col">ID check</th><th scope="col"><span className="la-visually-hidden">Open</span></th></tr></thead>
   <tbody>{rows.map(c=><tr key={c.id}>
    <td data-label="Customer"><strong>{c.full_name||'Name not given'}</strong><small>{c.email||'No email'}{c.username?' · @'+c.username:''}</small></td>
    <td data-label="Phone">{c.phone?<a href={'tel:'+c.phone}>{c.phone}</a>:'—'}</td>
    <td data-label="Joined">{date(c.created_at)}</td>
    <td data-label="Last sign-in">{date(c.last_sign_in_at)}</td>
    <td data-label="Applications">{c.submitted} submitted{c.applications>c.submitted?<small>{c.applications-c.submitted} draft</small>:null}</td>
    <td data-label="Referrals">{c.referrals}</td>
    <td data-label="ID check"><span className={'la-pill la-pill-'+(c.kyc_status||'none')}>{(c.kyc_status||'not started').replaceAll('_',' ')}</span></td>
    <td><Link href={'/admin/customers/'+c.id} className="la-row-link">Open <AdminIcon name="arrow" size={14}/></Link></td>
   </tr>)}</tbody></table></div>}
  <p className="la-note">Showing {rows.length} of {all.length} records. Personal data is for Landshop customer service only.</p>
 </main>;
}
