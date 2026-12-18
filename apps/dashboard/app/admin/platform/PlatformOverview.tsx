import Link from '../../../components/IntentLink';
import AdminIcon,{type AdminIconName} from '../AdminIcon';
import {naira,date,label} from './format';
/** Platform KPIs from landshop_admin_platform_overview (customers, KYC, applications, investments, referrals, queues). */
type O={customers:number;new_7d:number;new_30d:number;email_verified:number;kyc_pending:number;kyc_approved:number;kyc_rejected:number;applications:Record<string,number>|null;investments_active:number;investments_total_kobo:number;payments_received_kobo:number;outstanding_kobo:number;overdue_kobo:number;properties_allocated:number;projects:number;referral_links:number;referral_depth:number;documents_pending:number;support_open:number;enquiries_open:number;rewards_pending:number;recent_registrations:{user_id:string;name:string;code:string;joined_at:string;kyc:string|null}[]};
export default function PlatformOverview({o}:{o:O}){
 const apps=o.applications||{};const n=(k:string)=>apps[k]||0;
 const tiles:[string,string,string,AdminIconName,string][]=[
  ['Customers',String(o.customers),o.new_7d+' this week · '+o.new_30d+' this month','users','/admin/customers'],
  ['KYC',o.kyc_approved+' verified',o.kyc_pending+' waiting · '+o.kyc_rejected+' rejected','shield','/admin/kyc'],
  ['Applications',String(n('submitted')+n('review')+n('info_required'))+' open',n('approved')+' approved · '+n('rejected')+' declined','document','/admin/applications'],
  ['Investments',naira(o.investments_total_kobo),o.investments_active+' active · '+naira(o.payments_received_kobo)+' received','chart','/admin/investments'],
  ['Outstanding',naira(o.outstanding_kobo),naira(o.overdue_kobo)+' overdue','wallet','/admin/investments'],
  ['Referral network',o.referral_links+' referred',o.referral_depth+' levels deep','share','/admin/referrals/network']];
 const queues:[string,number,string][]=[['Documents to review',o.documents_pending,'/admin/documents'],['Rewards to approve',o.rewards_pending,'/admin/rewards'],['Open support tickets',o.support_open,'/admin/support'],['Open enquiries',o.enquiries_open,'/admin/enquiries'],['Properties allocated',o.properties_allocated,'/admin/seven-cities'],['Projects',o.projects,'/admin/investments']];
 return <section className="la-page" aria-label="Platform overview">
  <div className="la-kpis pf-kpis">{tiles.map(([t,v,s,icon,href])=><Link key={t} href={href} className="la-kpi"><small>{t}</small><strong>{v}</strong><em>{s}</em><span className="la-kpi-icon"><AdminIcon name={icon}/></span></Link>)}</div>
  <div className="la-grid-2">
   <article className="la-card"><div className="la-card-head"><h2>Work waiting</h2></div><ul className="la-plain pf-list">{queues.map(([t,v,h])=><li key={t}><Link href={h}>{t}</Link> <strong className="pf-tag">{v}</strong></li>)}</ul></article>
   <article className="la-card"><div className="la-card-head"><h2>Newest registrations</h2><Link href="/admin/customers">All customers →</Link></div>
    {o.recent_registrations?.length?<ul className="la-plain pf-list">{o.recent_registrations.map(r=><li key={r.user_id}><Link href={'/admin/customers/'+r.user_id}>{r.code} · {r.name}</Link><small>{date(r.joined_at)} · KYC {label(r.kyc||'not started')}</small></li>)}</ul>:<p className="la-note">No registrations yet.</p>}</article>
  </div>
 </section>;
}
