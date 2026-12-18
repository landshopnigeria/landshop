import Link from '../../../components/IntentLink';
import {requireLandshopStaff} from '../../../lib/admin-access';
export const dynamic='force-dynamic';
export const metadata={title:'Applications | Landshop admin'};
type Search={status?:string;product?:string};
const PLAN:Record<string,string>={develop_land:'Develop Land',develop_house:'Develop House',beta_mortgage:'Beta Mortgage',mortgage_xtra:'Mortgage Xtra',inspection:'Inspection',incubate:'Incubate',thrift:'Thrift'};
const STATUS:Record<string,string>={'':'All',submitted:'New',review:'In review',info_required:'More info requested',approved:'Approved',rejected:'Declined',cancelled:'Cancelled',completed:'Completed',draft:'Drafts',withdrawn:'Withdrawn'};
export default async function ApplicationQueue({searchParams}:{searchParams:Promise<Search>}){
 const {status,product}=await searchParams;
 const current=Object.keys(STATUS).includes(status||'')?status||'':'';
 const kind=Object.keys(PLAN).includes(product||'')?product||'':'';
 const {db}=await requireLandshopStaff(['owner','ceo','founder','technology_officer','technology_consultant','admin','operations','legal','finance']);
 let req=db.from('applications').select('id,kind,status,created_at,applicant_id,answers').order('created_at',{ascending:false}).limit(300);
 if(current)req=req.eq('status',current);else req=req.neq('status','draft');
 if(kind)req=req.eq('kind',kind);
 const [{data,error},totals]=await Promise.all([req,db.from('applications').select('status').limit(5000)]);
 const ids=Array.from(new Set((data||[]).map(a=>a.applicant_id)));
 const {data:people}=ids.length?await db.from('profiles').select('id,full_name,phone').in('id',ids):{data:[]};
 const who=new Map((people||[]).map((p:any)=>[p.id,p]));
 const count:Record<string,number>={};for(const t of totals.data||[])count[t.status]=(count[t.status]||0)+1;
 const all=Object.entries(count).filter(([s])=>s!=='draft').reduce((n,[,v])=>n+v,0);
 const href=(s:string,k=kind)=>'/admin/applications?'+new URLSearchParams({...(s?{status:s}:{}),...(k?{product:k}:{})}).toString();
 return <main className="la-page">
  <header className="la-page-head"><div><small>Customers</small><h1>Applications</h1><p>Every product form customers submit. Open one to review it and move it forward; the customer is emailed automatically at each step.</p></div></header>
  <nav className="la-chips" aria-label="Filter by status">{Object.entries(STATUS).map(([s,name])=><Link key={s} href={href(s)} aria-current={current===s?'page':undefined}>{name}<strong>{s?count[s]||0:all}</strong></Link>)}</nav>
  <nav className="la-chips la-chips-small" aria-label="Filter by product"><Link href={href(current,'')} aria-current={!kind?'page':undefined}>All products</Link>{Object.entries(PLAN).map(([k,name])=><Link key={k} href={href(current,k)} aria-current={kind===k?'page':undefined}>{name}</Link>)}</nav>
  {error?<p className="la-alert" role="alert">Applications could not be loaded with your current permissions.</p>:!data?.length?<div className="la-card la-empty">No applications match this view.</div>:
  <div className="la-table-wrap"><table className="la-table">
   <thead><tr><th scope="col">Reference</th><th scope="col">Customer</th><th scope="col">Product</th><th scope="col">Status</th><th scope="col">Received</th><th scope="col"><span className="la-visually-hidden">Open</span></th></tr></thead>
   <tbody>{data.map(a=>{const p:any=who.get(a.applicant_id);const ans=(a.answers||{}) as Record<string,string>;const name=p?.full_name||[ans.first_name,ans.surname||ans.last_name].filter(Boolean).join(' ')||'Customer';return <tr key={a.id}>
    <td data-label="Reference"><strong>LS-{a.id.slice(0,8).toUpperCase()}</strong></td>
    <td data-label="Customer"><strong>{name}</strong><small>{p?.phone||ans.phone||ans.mobile||''}</small></td>
    <td data-label="Product">{PLAN[a.kind]||a.kind}</td>
    <td data-label="Status"><span className={'la-pill la-pill-'+a.status}>{STATUS[a.status]||a.status}</span></td>
    <td data-label="Received">{new Date(a.created_at).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'})}</td>
    <td><Link className="la-row-link" href={'/admin/applications/'+a.id}>Review →</Link></td></tr>})}</tbody></table></div>}
 </main>;
}
