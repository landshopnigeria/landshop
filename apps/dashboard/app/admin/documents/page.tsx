import Link from '../../../components/IntentLink';
import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT,date,label} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import Unavailable from '../platform/Unavailable';
import DocumentReview from './DocumentReview';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Customer documents | Landshop admin'};
export default async function Page({searchParams}:{searchParams:Promise<{status?:string}>}){
 const {status='submitted'}=await searchParams;
 const {db}=await requireLandshopStaff(MANAGEMENT);
 let q=db.from('customer_documents').select('id,user_id,document_type,file_name,mime_type,size_bytes,status,review_note,created_at,reviewed_at').neq('status','replaced').order('created_at',{ascending:status==='submitted'}).limit(200);
 if(status!=='all')q=q.eq('status',status);
 const [{data,error},{perms}]=await Promise.all([q,myPermissions(db)]);
 if(error)return <main className="la-page"><Unavailable what="Customer documents" error={error.message}/></main>;
 const ids=[...new Set((data||[]).map(d=>d.user_id))];
 const people=ids.length?await db.from('profiles').select('id,full_name').in('id',ids):{data:[]};
 const names=Object.fromEntries((people.data||[]).map(p=>[p.id,p.full_name||'Customer']));
 return <main className="la-page">
  <header className="la-page-head"><div><small>Customers</small><h1>Customer documents</h1><p>Files customers upload from their portal. Opening a file creates a private link that expires after two minutes.</p></div></header>
  <nav className="la-chips">{['submitted','verified','rejected','all'].map(s=><Link key={s} href={'/admin/documents?status='+s} aria-current={status===s?'page':undefined}>{s==='submitted'?'Awaiting review':label(s)}</Link>)}</nav>
  {!data?.length?<div className="la-card la-empty">No documents in this view.</div>:
   <DocumentReview rows={(data||[]).map(d=>({...d,name:names[d.user_id]||'Customer',when:date(d.created_at)}))} canReview={perms.has('documents.review')}/>}
 </main>;
}
