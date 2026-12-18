import Link from '../../../../components/IntentLink';
import {notFound} from 'next/navigation';
import {requireLandshopStaff} from '../../../../lib/admin-access';
import ApplicationDecision from './ApplicationDecision';
export const dynamic='force-dynamic';
export const metadata={title:'Application review | Landshop admin'};
const PLAN:Record<string,string>={develop_land:'Develop Land',develop_house:'Develop House',beta_mortgage:'Beta Mortgage',mortgage_xtra:'Mortgage Xtra',inspection:'Inspection',incubate:'Incubate',thrift:'Thrift'};
const STATUS:Record<string,string>={submitted:'New',review:'In review',info_required:'More information requested',approved:'Approved',rejected:'Declined',cancelled:'Cancelled',completed:'Completed',draft:'Draft',withdrawn:'Withdrawn'};
export default async function ReviewApplication({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(id))notFound();
 const {db,user}=await requireLandshopStaff(['owner','ceo','founder','technology_officer','technology_consultant','admin','operations','legal','finance']);
 const {data,error}=await db.from('applications').select('id,applicant_id,kind,status,created_at,answers').eq('id',id).maybeSingle();
 if(error||!data)notFound();
 const [{data:documents},{data:person},{data:manager},{data:history},statusHistory,reviewers,perms,extra]=await Promise.all([
  db.from('application_documents').select('id,document_type,created_at').eq('application_id',id),
  db.from('profiles').select('full_name,phone,kyc_status,created_at').eq('id',data.applicant_id).maybeSingle(),
  db.rpc('landshop_is_management',{p_user:user.id}),
  db.from('landshop_comm_events').select('id,event_type,occurred_at').eq('source_type','applications').eq('source_id',id).order('occurred_at',{ascending:true}),
  db.from('application_status_history').select('old_status,new_status,reason,actor_id,created_at').eq('application_id',id).order('created_at',{ascending:true}),
  db.rpc('landshop_admin_reviewers'),
  db.rpc('landshop_my_permissions'),
  db.from('applications').select('reference,assigned_reviewer,decision_reason').eq('id',id).maybeSingle()
 ]);
 // Platform update (status history, assignment, permissions) is optional: the page still works without it.
 const platform=!statusHistory.error;
 const permSet=new Set<string>(Array.isArray(perms.data)?perms.data as string[]:[]);
 const team=(reviewers.data||[]) as {user_id:string;full_name:string}[];
 const nameOf=(uid:string|null)=>team.find(t=>t.user_id===uid)?.full_name||(uid===data.applicant_id?'Customer':uid?'Team member':'System');
 const masked=(key:string,value:unknown)=>{
  const s=String(value??'');
  if(/account_number|nhf_number|bvn|nin/i.test(key))return s.length>4?'•••• '+s.slice(-4):'••••';
  if(/declaration_accepted|terms/i.test(key))return s==='true'?'Accepted':s==='false'?'Not accepted':s;
  return s||'—';
 };
 const fields=Object.entries((data.answers||{}) as Record<string,unknown>).filter(([key])=>!['form_slug','password','password_confirm'].includes(key));
 const EVENT:Record<string,string>={application_received:'Received email',application_in_review:'Under review email',application_info_needed:'More information email',application_approved:'Approval email',application_declined:'Decline email'};
 return <main className="la-page">
  <Link href="/admin/applications" className="la-back">← Applications</Link>
  <header className="la-page-head"><div><small>{PLAN[data.kind]||data.kind}</small><h1>Application {extra.data?.reference||'LS-'+data.id.slice(0,8).toUpperCase()}</h1>
   <p><span className={'la-pill la-pill-'+data.status}>{STATUS[data.status]||data.status}</span> Received {new Date(data.created_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'})}</p></div></header>
  <div className="la-grid-2 la-detail">
   <section className="la-card la-span-2"><div className="la-card-head"><h2>Form answers</h2></div>
    <dl className="la-fields">{fields.map(([key,value])=><div key={key}><dt>{key.replaceAll('_',' ')}</dt><dd>{masked(key,value)}</dd></div>)}</dl>
    <p className="la-note">Bank, NHF and identity numbers are masked. Do not copy personal data into other systems.</p>
   </section>
   <aside className="la-stack">
    <section className="la-card"><div className="la-card-head"><h2>Decision</h2></div>
     {(platform?permSet.has('applications.decide'):manager===true)?<ApplicationDecision id={data.id} status={data.status} platform={platform} reviewers={team} assigned={extra.data?.assigned_reviewer||null} canAssign={permSet.has('applications.assign')}/>:<p className="la-note">Your account cannot change an application’s status.</p>}
     {extra.data?.decision_reason&&<p className="la-note">Reason shown to the customer: {extra.data.decision_reason}</p>}
    </section>
    {platform&&<section className="la-card"><div className="la-card-head"><h2>Status history</h2></div>
     <ol className="la-timeline">{(statusHistory.data||[]).map((h,i)=><li key={i}><strong>{STATUS[h.new_status]||h.new_status}</strong><small>{new Date(h.created_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'})} · {nameOf(h.actor_id)}{h.reason?' · '+h.reason:''}</small></li>)}</ol></section>}
    <section className="la-card"><div className="la-card-head"><h2>Customer</h2><Link href={'/admin/customers/'+data.applicant_id}>Customer 360 →</Link></div>
     <p><strong>{person?.full_name||'Name not given'}</strong><br/>{person?.phone||'No phone saved'}<br/><small>ID check: {(person?.kyc_status||'not started').replaceAll('_',' ')}</small></p></section>
    <section className="la-card"><div className="la-card-head"><h2>Documents</h2></div>
     {documents?.length?<ul className="la-plain">{documents.map(doc=><li key={doc.id}>{doc.document_type.replaceAll('_',' ')} <small>{new Date(doc.created_at).toLocaleDateString('en-NG')}</small></li>)}</ul>:<p className="la-note">No documents uploaded.</p>}
     <p className="la-note">Documents stay private. Downloads go through the audited KYC review.</p></section>
    <section className="la-card"><div className="la-card-head"><h2>Customer emails</h2><Link href="/admin/messages">Settings →</Link></div>
     {history?.length?<ol className="la-timeline">{history.map(h=><li key={h.id}><strong>{EVENT[h.event_type]||h.event_type.replaceAll('_',' ')}</strong><small>{new Date(h.occurred_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'})}</small></li>)}</ol>:<p className="la-note">No automatic emails recorded for this application yet.</p>}</section>
   </aside>
  </div>
 </main>;
}
