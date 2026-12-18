import Link from '../../components/IntentLink';
import CommandDashboard from './CommandDashboard';
import {requireLandshopStaff} from '../../lib/admin-access';
import PlatformOverview from './platform/PlatformOverview';
import './platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Admin dashboard | Landshop'};
const WEEKS=12;
export default async function Admin(){
 const {db,delegated}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 if(delegated){
  // Invited staff: a simple start page with only the areas they were given.
  const {data}=await db.rpc('landshop_my_admin_routes');const routes=(data||[]) as {prefix:string;label:string}[];
  return <main className="la-page"><header className="la-page-head"><div><small>Welcome</small><h1>Your Landshop workspace</h1><p>These are the areas you have been given access to. Ask your manager if you need more.</p></div></header>
   <div className="la-kpis pf-kpis">{routes.map(r=><Link key={r.prefix} href={r.prefix} className="la-kpi"><small>Open</small><strong>{r.label}</strong></Link>)}</div></main>;
 }
 const since=new Date(Date.now()-WEEKS*7*86400000).toISOString();
 const count=async(table:string,apply?:(q:any)=>any)=>{let q:any=db.from(table).select('*',{count:'exact',head:true});if(apply)q=apply(q);const r=await q;return r.error?null:(r.count as number)};
 const [platform,customers,newCustomers,enquiries,openEnquiries,kyc,referrals,properties,signups,apps,recentEnquiries,outbox,emailChannel,rules,recentCustomers]=await Promise.all([
  db.rpc('landshop_admin_platform_overview'),
  count('profiles'),
  count('profiles',q=>q.gte('created_at',new Date(Date.now()-7*86400000).toISOString())),
  count('contact_enquiries'),
  count('contact_enquiries',q=>q.in('status',['new','assigned','in_progress'])),
  count('kyc_submissions',q=>q.in('status',['submitted','pending','under_review'])),
  count('referral_edges'),
  count('properties'),
  db.from('profiles').select('created_at').gte('created_at',since).limit(5000),
  db.from('applications').select('id,kind,status,created_at,applicant_id').order('created_at',{ascending:false}).limit(1000),
  db.from('contact_enquiries').select('id,full_name,topic,status,created_at').order('created_at',{ascending:false}).limit(5),
  db.from('landshop_comm_outbox').select('status').limit(5000),
  db.from('landshop_comm_channels').select('enabled').eq('channel','email').maybeSingle(),
  db.from('landshop_comm_delivery_rules').select('id',{count:'exact',head:true}).eq('channel','email').eq('enabled',true),
  db.rpc('landshop_admin_customers',{p_search:null,p_limit:6})
 ]);
 const weekStart=(d:Date)=>{const x=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return x};
 const first=weekStart(new Date(Date.now()-(WEEKS-1)*7*86400000));
 const weeks=Array.from({length:WEEKS},(_,i)=>{const d=new Date(first);d.setUTCDate(d.getUTCDate()+i*7);return {label:d.toLocaleDateString('en-NG',{day:'numeric',month:'short',timeZone:'UTC'}),start:d.getTime(),signups:0,applications:0}});
 const bucket=(iso:string)=>{const t=new Date(iso).getTime();const i=Math.floor((t-first.getTime())/(7*86400000));return i>=0&&i<WEEKS?i:-1};
 for(const p of signups.data||[]){const i=bucket(p.created_at);if(i>=0)weeks[i].signups++}
 const applications=(apps.data||[]) as {id:string;kind:string;status:string;created_at:string;applicant_id:string}[];
 for(const a of applications){if(a.status==='draft')continue;const i=bucket(a.created_at);if(i>=0)weeks[i].applications++}
 const byStatus:Record<string,number>={};const byKind:Record<string,number>={};
 for(const a of applications){byStatus[a.status]=(byStatus[a.status]||0)+1;if(a.status!=='draft')byKind[a.kind]=(byKind[a.kind]||0)+1}
 const messages:Record<string,number>={};for(const o of outbox.data||[])messages[o.status]=(messages[o.status]||0)+1;
 // Platform KPIs appear once the platform database update is live; the dashboard below works either way.
 const platformShown=!platform.error&&!!platform.data&&typeof platform.data==='object'&&!Array.isArray(platform.data);
 return <><CommandDashboard platformShown={platformShown} platform={platformShown?<PlatformOverview o={platform.data}/>:null}
  metrics={{customers,newCustomers,enquiries,openEnquiries,kyc,referrals,properties,applications:apps.error?null:applications.length,submitted:apps.error?null:applications.filter(a=>a.status!=='draft').length}}
  weeks={weeks} byStatus={byStatus} byKind={byKind}
  recentApplications={applications.filter(a=>a.status!=='draft').slice(0,6)}
  recentEnquiries={(recentEnquiries.data||[]) as any[]}
  recentCustomers={(recentCustomers.data||[]) as any[]}
  automation={{emailOn:emailChannel.data?.enabled===true,rules:rules.count??0,messages,available:!outbox.error}}/></>;
}
