import Link from '../../components/IntentLink';
import AdminIcon from './AdminIcon';
type Week={label:string;signups:number;applications:number};
type Props={
 metrics:Record<string,number|null>;weeks:Week[];byStatus:Record<string,number>;byKind:Record<string,number>;
 recentApplications:{id:string;kind:string;status:string;created_at:string}[];
 recentEnquiries:{id:string;full_name:string|null;topic:string|null;status:string;created_at:string}[];
 recentCustomers:{id:string;full_name:string|null;email:string|null;created_at:string;submitted:number}[];
 automation:{emailOn:boolean;rules:number;messages:Record<string,number>;available:boolean};
 /** The platform overview above already shows customers, applications and newest registrations: do not repeat them. */
 platformShown?:boolean;
 platform?:React.ReactNode;
};
const num=(v:number|null|undefined)=>v===null||v===undefined?'—':new Intl.NumberFormat('en-NG').format(v);
const label=(s:string)=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const date=(iso:string)=>new Date(iso).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'});
const PLAN:Record<string,string>={develop_land:'Develop Land',develop_house:'Develop House',beta_mortgage:'Beta Mortgage',mortgage_xtra:'Mortgage Xtra',inspection:'Inspection',incubate:'Incubate',thrift:'Thrift'};

function TrendChart({weeks}:{weeks:Week[]}){
 const W=960,H=300,P={l:44,r:16,t:16,b:40};
 const max=Math.max(4,...weeks.map(w=>Math.max(w.signups,w.applications)));
 const x=(i:number)=>P.l+i*(W-P.l-P.r)/Math.max(1,weeks.length-1);
 const y=(v:number)=>H-P.b-v*(H-P.t-P.b)/max;
 const line=(k:'signups'|'applications')=>weeks.map((w,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(w[k]).toFixed(1)).join(' ');
 const area=line('signups')+` L${x(weeks.length-1)} ${H-P.b} L${x(0)} ${H-P.b} Z`;
 const ticks=[0,Math.round(max/2),max];
 const total=(k:'signups'|'applications')=>weeks.reduce((s,w)=>s+w[k],0);
 return <figure className="la-chart">
  <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`New customers and submitted applications per week for the last ${weeks.length} weeks: ${total('signups')} customers, ${total('applications')} applications.`}>
   <defs><linearGradient id="la-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2ba47a" stopOpacity=".28"/><stop offset="1" stopColor="#2ba47a" stopOpacity="0"/></linearGradient></defs>
   {ticks.map(t=><g key={t}><line x1={P.l} x2={W-P.r} y1={y(t)} y2={y(t)} className="la-grid"/><text x={P.l-8} y={y(t)+4} textAnchor="end" className="la-axis">{t}</text></g>)}
   {weeks.map((w,i)=>i%2===0?<text key={w.label} x={x(i)} y={H-10} textAnchor="middle" className="la-axis">{w.label}</text>:null)}
   <path d={area} fill="url(#la-area)"/>
   <path d={line('signups')} className="la-line-green"/>
   <path d={line('applications')} className="la-line-orange"/>
   {weeks.map((w,i)=><g key={'p'+i}><circle cx={x(i)} cy={y(w.signups)} r="3.5" className="la-dot-green"><title>{`${w.label}: ${w.signups} new customers`}</title></circle><circle cx={x(i)} cy={y(w.applications)} r="3.5" className="la-dot-orange"><title>{`${w.label}: ${w.applications} applications`}</title></circle></g>)}
  </svg>
  <figcaption><span><i className="la-key-green"/>New customers ({total('signups')})</span><span><i className="la-key-orange"/>Submitted applications ({total('applications')})</span></figcaption>
 </figure>;
}

export default function CommandDashboard({metrics:m,weeks,byStatus,byKind,recentApplications,recentEnquiries,recentCustomers,automation,platformShown=false,platform=null}:Props){
 const kinds=Object.entries(byKind).sort((a,b)=>b[1]-a[1]);const kindMax=Math.max(1,...kinds.map(k=>k[1]));
 const pipeline=['submitted','review','approved','rejected'].map(s=>[s,byStatus[s]||0] as const);
 const sent=(automation.messages.accepted||0)+(automation.messages.delivered||0);
 const queued=(automation.messages.queued||0)+(automation.messages.retry||0)+(automation.messages.leased||0);
 const failed=(automation.messages.failed||0)+(automation.messages.uncertain||0);
 const kpis=[
  {label:'Customers',value:m.customers,note:num(m.newCustomers)+' new this week',href:'/admin/customers',icon:'users' as const},
  {label:'Applications submitted',value:m.submitted,note:num(byStatus.submitted||0)+' waiting for review',href:'/admin/applications?status=submitted',icon:'document' as const},
  {label:'Website enquiries',value:m.enquiries,note:num(m.openEnquiries)+' still open',href:'/admin/enquiries',icon:'mail' as const},
  {label:'Referral sign-ups',value:m.referrals,note:'Customers who joined with a link',href:'/admin/reports/referrals',icon:'share' as const}
 ];
 return <main className="la-overview">
  <header className="la-hero">
   <div><small>Landshop admin</small><h1>Good to see you. Here is <em>today at a glance.</em></h1><p>Customers, applications, enquiries and automatic messages in one place.</p></div>
   <div className="la-hero-actions"><Link href="/admin/customers" className="la-btn la-btn-orange">View customers</Link><Link href="/admin/reports" className="la-btn la-btn-ghost">Export records</Link></div>
  </header>
  {platform}
  {!platformShown&&<section className="la-kpis" aria-label="Key figures">{kpis.map(k=><Link key={k.label} href={k.href} className="la-kpi"><span className="la-kpi-icon" aria-hidden="true"><AdminIcon name={k.icon} size={20}/></span><small>{k.label}</small><strong>{num(k.value)}</strong><em>{k.note}</em></Link>)}</section>}
  <div className="la-grid-2">
   <section className="la-card la-span-2 la-phone-hide"><div className="la-card-head"><h2>Growth over the last 12 weeks</h2><Link href="/admin/reports">Reports →</Link></div><TrendChart weeks={weeks}/></section>
   <section className="la-card"><div className="la-card-head"><h2>Application pipeline</h2><Link href="/admin/applications">Open queue →</Link></div>
    <ol className="la-pipeline">{pipeline.map(([s,v])=><li key={s}><Link href={'/admin/applications?status='+s}><span>{s==='review'?'In review':label(s)}</span><strong>{num(v)}</strong></Link></li>)}</ol>
    <h3 className="la-sub">By product</h3>
    {kinds.length?<ul className="la-bars">{kinds.map(([k,v])=><li key={k}><span>{PLAN[k]||label(k)}</span><i><b style={{width:(v/kindMax*100)+'%'}}/></i><strong>{v}</strong></li>)}</ul>:<p className="la-empty">No submitted applications yet. They appear here as soon as a customer submits a form.</p>}
   </section>
   <section className="la-card"><div className="la-card-head"><h2>Automatic messages</h2><Link href="/admin/messages">Manage →</Link></div>
    <p className={'la-status '+(automation.emailOn?'is-on':'is-off')}><span aria-hidden="true">●</span>{automation.emailOn?'Automatic emails are ON':'Automatic emails are OFF'}</p>
    <dl className="la-mini-stats"><div><dt>Journeys</dt><dd>{num(automation.rules)}</dd></div><div><dt>Sent</dt><dd>{num(sent)}</dd></div><div><dt>Waiting</dt><dd>{num(queued)}</dd></div><div><dt>Need a look</dt><dd className={failed?'la-warn':''}>{num(failed)}</dd></div></dl>
    <p className="la-note">Welcome, application, review, inspection, payment and referral emails use your Landshop templates.</p>
   </section>
   {!platformShown&&<section className="la-card"><div className="la-card-head"><h2>Newest customers</h2><Link href="/admin/customers">All customers →</Link></div>
    {recentCustomers.length?<ul className="la-list">{recentCustomers.map(c=><li key={c.id}><Link href={'/admin/users/'+c.id}><span className="la-initial" aria-hidden="true">{(c.full_name||c.email||'?').slice(0,1).toUpperCase()}</span><span><strong>{c.full_name||'Name not given'}</strong><small>{c.email||'No email'} · joined {date(c.created_at)}</small></span><em>{c.submitted?c.submitted+' app'+(c.submitted>1?'s':''):'No apps'}</em></Link></li>)}</ul>:<p className="la-empty">No customers yet.</p>}
   </section>}
   <section className="la-card"><div className="la-card-head"><h2>Latest applications</h2><Link href="/admin/applications">View all →</Link></div>
    {recentApplications.length?<ul className="la-list">{recentApplications.map(a=><li key={a.id}><Link href={'/admin/applications/'+a.id}><span className="la-initial" aria-hidden="true"><AdminIcon name="document" size={17}/></span><span><strong>{PLAN[a.kind]||label(a.kind)}</strong><small>LS-{a.id.slice(0,8).toUpperCase()} · {date(a.created_at)}</small></span><em className={'la-pill la-pill-'+a.status}>{a.status==='review'?'In review':label(a.status)}</em></Link></li>)}</ul>:<p className="la-empty">No submitted applications yet.</p>}
   </section>
   <section className="la-card"><div className="la-card-head"><h2>Latest enquiries</h2><Link href="/admin/enquiries">View all →</Link></div>
    {recentEnquiries.length?<ul className="la-list">{recentEnquiries.map(e=><li key={e.id}><Link href="/admin/enquiries"><span className="la-initial" aria-hidden="true"><AdminIcon name="mail" size={17}/></span><span><strong>{e.full_name||'Website visitor'}</strong><small>{e.topic||'General enquiry'} · {date(e.created_at)}</small></span><em className="la-pill">{label(e.status||'new')}</em></Link></li>)}</ul>:<p className="la-empty">No enquiries yet.</p>}
   </section>
  </div>
 </main>;
}
