'use client';
import {useEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import ReferralToolkit from './ReferralToolkit';
import SecureSignOut from './account/SecureSignOut';
import ReferralTree from './sections/ReferralTree';
import DocumentCenter from './sections/DocumentCenter';
import ProfileForm from './sections/ProfileForm';
import SecurityPanel from './sections/SecurityPanel';
import ApplicationActions,{formSlug} from './sections/ApplicationActions';
import NotificationsList from './sections/NotificationsList';
import Projections from './sections/Projections';
import {type PortalData,naira,day,PORTAL,referralLink,statusLabel,productOf} from './portal-types';

/**
 * Customer portal shell (owner directive 17 Dec 2026). Keeps the approved round-4 look
 * (cx- classes, orange actions, Landshop green on hover) and adds the fifteen sections.
 * Each section only shows the signed-in customer's own records.
 */
type Tab='overview'|'investments'|'applications'|'properties'|'documents'|'account'|'referrals'|'tree'|'earnings'|'transactions'|'notifications'|'support'|'kyc'|'security';
const I={
 home:'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',chart:'M4 20V10m6 10V4m6 16v-7m4 7V8',file:'M7 3h8l4 4v14H5V3h2Zm7 0v5h5M8 13h8m-8 4h8',
 building:'M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 8h2m4 0h2M8 12h2m4 0h2',folder:'M3 6h6l2 2h10v12H3z',user:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM3.5 21a8.5 8.5 0 0 1 17 0',
 users:'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 4 6',tree:'M12 3v6m0 0H6v4m6-4h6v4M4 13h4v4H4zm12 0h4v4h-4zM10 3h4v3h-4z',
 wallet:'M3 7h18v13H3zM3 7l2-3h14l2 3M16 13.5h2',card:'M3 6h18v12H3zM3 10h18M7 15h3',bell:'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
 help:'M4 14v-3a8 8 0 0 1 16 0v3M4 14H2v5h4v-6H4Zm16 0h2v5h-4v-6h2Z',shield:'M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6zM8.5 12l2.5 2.5 4.5-5',lock:'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3'
};
const groups:{label:string;items:{id:Tab;label:string;icon:string}[]}[]=[
 {label:'',items:[{id:'overview',label:'Overview',icon:I.home}]},
 {label:'Portfolio',items:[{id:'investments',label:'My Investments',icon:I.chart},{id:'applications',label:'My Applications',icon:I.file},{id:'properties',label:'My Properties',icon:I.building},{id:'documents',label:'My Documents',icon:I.folder}]},
 {label:'Network',items:[{id:'referrals',label:'Referral Network',icon:I.users},{id:'tree',label:'Referral Tree',icon:I.tree},{id:'earnings',label:'Earnings & Rewards',icon:I.wallet}]},
 {label:'Activity',items:[{id:'transactions',label:'Transactions',icon:I.card},{id:'notifications',label:'Notifications',icon:I.bell},{id:'support',label:'Customer Support',icon:I.help}]},
 {label:'Account',items:[{id:'account',label:'My Account',icon:I.user},{id:'kyc',label:'Profile & KYC',icon:I.shield},{id:'security',label:'Account Security',icon:I.lock}]}
];
const allTabs=groups.flatMap(g=>g.items);
const ADVISOR='https://wa.me/2348188866772?text='+encodeURIComponent('Hello, I would like to speak to a Landshop advisor.');
const kycLabel=(k:string)=>({approved:'Verified',pending:'Under review',rejected:'Needs attention',not_started:'Not started'} as Record<string,string>)[k]||k;
const tone=(s:string)=>['approved','completed','active','paid','verified'].includes(s)?'ok':['rejected','cancelled','defaulted','withdrawn'].includes(s)?'bad':['info_required','overdue','partial'].includes(s)?'warn':'neutral';
function Icon({d,size=19}:{d:string;size?:number}){return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>}
function Avatar({name,photo,size}:{name:string;photo:string|null;size:number}){
 return photo?<img className="cx-avatar" src={photo} alt={name} width={size} height={size} style={{width:size,height:size}}/>
  :<span className="cx-avatar cx-avatar-empty" style={{width:size,height:size,fontSize:size*.4}} aria-label="No photo yet">{name.slice(0,1).toUpperCase()}</span>;
}
function Pill({s,label}:{s:string;label?:string}){return <span className={'cp-pill cp-'+tone(s)}>{label||statusLabel[s]||s.replaceAll('_',' ')}</span>}
function Empty({title,body,action}:{title:string;body:string;action?:React.ReactNode}){return <article className="cx-card cx-empty cp-empty"><h3>{title}</h3><p>{body}</p>{action}</article>}

/** Verified payments graph (round 5 design), now fed by recorded investment payments and verified gateway payments. */
function PaymentsTrend({points}:{points:{at:string;kobo:number}[]}){
 const [range,setRange]=useState<6|12>(6),[hover,setHover]=useState<number|null>(null);
 const box=useRef<HTMLDivElement>(null);
 const months=useMemo(()=>{const out:{label:string;long:string;total:number}[]=[];const now=new Date();for(let i=range-1;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);
  out.push({label:d.toLocaleDateString('en-NG',{month:'short'}),long:d.toLocaleDateString('en-NG',{month:'long',year:'numeric'}),total:points.filter(p=>{const t=new Date(p.at);return t.getMonth()===d.getMonth()&&t.getFullYear()===d.getFullYear()}).reduce((s,p)=>s+p.kobo,0)})}return out},[points,range]);
 const W=600,H=150,P=8,top=Math.max(1,...months.map(m=>m.total))*1.15;
 const pts=months.map((m,i)=>({x:P+i*(W-2*P)/(months.length-1),y:H-P-(m.total/top)*(H-2*P)}));
 let d='M'+pts[0].x+' '+pts[0].y;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],cx=(a.x+b.x)/2;d+=' C'+cx+' '+a.y+' '+cx+' '+b.y+' '+b.x+' '+b.y}
 const area=d+' L'+pts[pts.length-1].x+' '+(H-P)+' L'+pts[0].x+' '+(H-P)+' Z';
 const total=months.reduce((s,m)=>s+m.total,0);
 const move=(e:PointerEvent<HTMLDivElement>)=>{const r=box.current?.getBoundingClientRect();if(!r)return;const x=(e.clientX-r.left)/r.width*W;let best=0;pts.forEach((p,i)=>{if(Math.abs(p.x-x)<Math.abs(pts[best].x-x))best=i});setHover(best)};
 const h=hover==null?null:pts[hover];
 return <article className="cx-card cx-trend-card">
  <div className="cx-trend-head"><div><h3>Payments</h3><div className="cx-trend-total"><strong>{naira(hover==null?total:months[hover].total)}</strong>{hover!=null&&<span className="cx-trend-sub">{months[hover].long}</span>}</div>
   <span className="cx-trend-sub">Recorded payments, last {range===6?'6 months':'12 months'}</span></div>
   <div className="cx-range" role="group" aria-label="Graph range">{([6,12] as const).map(r=><button key={r} type="button" className={range===r?'on':''} aria-pressed={range===r} onClick={()=>{setRange(r);setHover(null)}}>{r===6?'6M':'1Y'}</button>)}</div></div>
  <div className="cx-trend" ref={box} onPointerMove={move} onPointerDown={move} onPointerLeave={()=>setHover(null)} role="img" aria-label={'Recorded payments: '+months.map(m=>m.label+' '+naira(m.total)).join(', ')}>
   <svg viewBox={'0 0 '+W+' '+H} preserveAspectRatio="none" key={range}><defs><linearGradient id="cxArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f26b10" stopOpacity=".28"/><stop offset="1" stopColor="#f26b10" stopOpacity="0"/></linearGradient></defs>
    <g className="grid">{[0.25,0.5,0.75].map(f=><line key={f} x1={0} x2={W} y1={P+f*(H-2*P)} y2={P+f*(H-2*P)} vectorEffect="non-scaling-stroke"/>)}</g>
    <path className="area" d={area} fill="url(#cxArea)"/><path className="line" d={d} vectorEffect="non-scaling-stroke"/>{h?<line className="cursor" x1={h.x} x2={h.x} y1={0} y2={H} vectorEffect="non-scaling-stroke"/>:null}</svg>
   {h&&<span className="cx-dot hot" style={{left:(h.x/W*100)+'%',top:(h.y/H*100)+'%'}}/>}
   {h&&<span className="cx-tip" style={{left:(h.x/W*100)+'%'}}>{naira(months[hover!].total)}<small>{months[hover!].label}</small></span>}
  </div>
  <div className="cx-trend-labels">{months.map((m,i)=><span key={m.long} style={range===12&&(months.length-1-i)%2?{visibility:'hidden'}:undefined}>{m.label}</span>)}</div>
  {total===0&&<p className="cx-muted">Your payments will show here once Landshop records them.</p>}
 </article>;
}

export default function CustomerDashboard({brand,data}:{brand:{home:string;logo:string};data:PortalData}){
 const {home:HOME,logo:LOGO}=brand;const u=data.user;
 const [tab,setTab]=useState<Tab>('overview'),[menu,setMenu]=useState(false),[photo,setPhoto]=useState(u.photo);
 const [unread,setUnread]=useState((data.notifications||[]).filter(n=>!n.read_at).length);
 useEffect(()=>{const h=window.location.hash.slice(1) as Tab;if(allTabs.some(t=>t.id===h))setTab(h)},[]);
 const open=(t:Tab)=>{setTab(t);setMenu(false);history.replaceState(null,'','#'+t);window.scrollTo({top:0,behavior:'smooth'})};
 const code=data.identity?.code||null;
 const invest=data.investments||[];
 const principal=invest.filter(i=>i.status!=='cancelled').reduce((s,i)=>s+Number(i.principal_kobo),0);
 const paid=invest.reduce((s,i)=>s+Number(i.paid_kobo),0);
 const outstanding=Math.max(principal-paid,0);
 const overdue=invest.reduce((s,i)=>s+Number(i.overdue_kobo),0);
 const nextDue=invest.map(i=>i.next_due).filter(Boolean).sort((a,b)=>a!.due_date.localeCompare(b!.due_date))[0]||null;
 const points=[...data.investmentPayments.filter(p=>!p.reversed_at).map(p=>({at:p.paid_at,kobo:Number(p.amount_kobo)})),
  ...data.gatewayPayments.filter(p=>p.verified_at&&!data.investmentPayments.some(x=>x.reference===p.reference)).map(p=>({at:p.verified_at!,kobo:Number(p.amount_kobo)}))];
 const latestApp=data.applications.find(a=>a.status!=='draft')||data.applications[0];
 const approvedRewards=data.rewards.filter(r=>r.direction==='credit'&&['approved','paid'].includes(r.status)).reduce((s,r)=>s+Number(r.amount_kobo),0);
 const title=allTabs.find(t=>t.id===tab)!.label;
 const historyOf=(id:string)=>data.history.filter(h=>h.application_id===id);
 const properties=[...invest.filter(i=>i.property||i.project||i.allocation).map(i=>({key:i.id,title:i.property?.title||i.project?.name||i.name,sub:i.project?.location||i.category,status:i.allocation?.status||i.status,ref:i.allocation?.reference||i.reference,peg:i.allocation?.peg||null})),
  ...data.allocations.filter(a=>!invest.some(i=>i.allocation?.reference===a.reference)).map(a=>({key:a.id,title:'Allocation '+a.reference,sub:a.allocation_type,status:a.status,ref:a.reference,peg:a.peg_identifier}))];
 return <div className="cx-shell cp-shell">
  <aside className={'cx-side'+(menu?' open':'')}>
   <a className="cx-logo" href={HOME} aria-label="Landshop homepage"><img src={LOGO} alt="Landshop" width={150} height={62}/></a>
   <nav aria-label="Customer portal" className="cp-nav">{groups.map(g=><div key={g.label||'top'} className="cp-nav-group">{g.label&&<small>{g.label}</small>}
    {g.items.map(t=><button type="button" key={t.id} className={tab===t.id?'on':''} aria-current={tab===t.id?'page':undefined} onClick={()=>open(t.id)}><Icon d={t.icon}/><span>{t.label}</span>{t.id==='notifications'&&unread>0&&<b className="cp-badge" aria-label={unread+' unread'}>{unread}</b>}</button>)}</div>)}</nav>
   <div className="cx-side-foot"><a className="cx-btn cx-advisor" href={ADVISOR} target="_blank" rel="noopener noreferrer"><Icon d={I.help} size={17}/>Speak to an advisor</a></div>
  </aside>
  {menu&&<button type="button" className="cx-scrim" aria-label="Close menu" onClick={()=>setMenu(false)}/>}
  <div className="cx-main">
   <header className="cx-top">
    <button type="button" className="cx-menu" aria-label="Open menu" onClick={()=>setMenu(true)}><Icon d="M4 7h16M4 12h16M4 17h16"/></button>
    <a className="cx-top-logo" href={HOME} aria-label="Landshop homepage"><img src={LOGO} alt="Landshop" width={110} height={46}/></a>
    <h1>{title}</h1>
    <button type="button" className="cp-bell" aria-label={'Notifications'+(unread?', '+unread+' unread':'')} onClick={()=>open('notifications')}><Icon d={I.bell}/>{unread>0&&<b>{unread}</b>}</button>
    <button type="button" className="cx-avatar-btn" aria-label="Open my account" onClick={()=>open('account')}><Avatar name={u.fullName} photo={photo} size={40}/></button>
   </header>
   <main className="cx-content" key={tab}>
    {data.corrections.map(c=><section key={c.id} className="cp-alert warn" role="status"><b>{c.scope==='profile'?'Please correct your registration details':'Please correct application '+(c.application_ref||'')}.</b> {c.message} <small>Open until {day(c.expires_at)}.</small> {c.scope==='profile'?<button type="button" className="cx-link" onClick={()=>open('account')}>Correct my details</button>:<a className="cx-link" href={PORTAL+'/applications'+(c.application_kind&&formSlug[c.application_kind]?'/'+formSlug[c.application_kind]:'')}>Edit my application</a>}</section>)}
    {tab==='overview'&&<>
     <section className="cx-hello cp-hello"><div className="cp-hello-id"><Avatar name={u.fullName} photo={photo} size={72}/><div><p>Welcome back,</p><h2>{u.fullName}</h2>
      <p className="cp-ids">{data.identity?.customer_ref&&<span>Customer ID <b>{data.identity.customer_ref}</b></span>}{code&&<span>Referral code <b>{code}</b></span>}<span>Joined {day(u.joined)}</span></p></div></div>
      <a className="cx-btn" href={PORTAL+'/applications'}>Start a new application</a></section>
     <section className="cx-stats cp-stats">
      {[['Amount invested',naira(principal),I.chart],['Paid to date',naira(paid),I.wallet],['Outstanding',naira(outstanding),I.card],['KYC status',kycLabel(u.kyc),I.shield]].map(([k,v,d],i)=><article key={k} style={{['--i' as string]:i}}><span className="cx-stat-icon"><Icon d={d}/></span><small>{k}</small><strong>{v}</strong></article>)}
     </section>
     {(overdue>0||nextDue)&&<section className={'cp-alert'+(overdue>0?' warn':'')} role="status">{overdue>0?<>You have <b>{naira(overdue)}</b> overdue. </>:null}{nextDue&&<>Next payment: <b>{naira(nextDue.amount_kobo)}</b> due {day(nextDue.due_date)}.</>} <button type="button" className="cx-link" onClick={()=>open('investments')}>View schedule</button></section>}
     <section className="cx-grid"><PaymentsTrend points={points}/>
      <article className="cx-card"><div className="cx-card-head"><h3>Notifications</h3><button type="button" className="cx-link" onClick={()=>open('notifications')}>View all</button></div>
       {(data.notifications||[]).length?<ul className="cx-activity">{data.notifications!.slice(0,5).map(n=><li key={n.id}><span/><div><strong>{n.title}</strong><small>{day(n.created_at)}</small></div></li>)}</ul>:<p className="cx-muted">Important updates will show here.</p>}</article>
     </section>
     <section className="cp-two">
      <article className="cx-card"><div className="cx-card-head"><h3>Application status</h3><button type="button" className="cx-link" onClick={()=>open('applications')}>Open</button></div>
       {latestApp?<p><strong>{productOf[latestApp.kind]||latestApp.kind}</strong> · {latestApp.reference||latestApp.id.slice(0,8).toUpperCase()} <Pill s={latestApp.status}/></p>:<p className="cx-muted">No applications yet.</p>}</article>
      <article className="cx-card"><div className="cx-card-head"><h3>Referral activity</h3><button type="button" className="cx-link" onClick={()=>open('referrals')}>Open</button></div>
       <p className="cp-mini-stats"><span><b>{data.stats?.direct??0}</b> direct</span><span><b>{data.stats?.network??0}</b> in network</span><span><b>{naira(approvedRewards)}</b> approved rewards</span></p>
       {code&&<p className="cp-link-line"><code>{referralLink(code)}</code></p>}</article>
     </section>
     <section className="cx-card"><div className="cx-card-head"><h3>Investment progress</h3><button type="button" className="cx-link" onClick={()=>open('investments')}>View all</button></div>
      {invest.length?<div className="cx-portfolio">{invest.slice(0,3).map(i=>{const pct=i.principal_kobo?Math.min(100,Math.round(Number(i.paid_kobo)/Number(i.principal_kobo)*100)):0;return <div key={i.id}><strong>{i.name}</strong><small>{i.reference} · {pct}% paid</small><span className="cx-bar"><i style={{width:pct+'%'}}/></span></div>})}</div>
       :<p className="cx-muted">Investments appear here once Landshop confirms your approved application.</p>}</section>
    </>}

    {tab==='investments'&&<section className="cx-list">
     {data.investments===null?<Empty title="Investments are not available yet" body="This section switches on when Landshop releases the investment records update."/>
     :!invest.length?<Empty title="No investments yet" body="When Landshop confirms an approved application, your investment, payment plan and schedule appear here." action={<a className="cx-btn" href={PORTAL+'/applications'}>Start an application</a>}/>
     :invest.map(i=>{const pct=i.principal_kobo?Math.min(100,Math.round(Number(i.paid_kobo)/Number(i.principal_kobo)*100)):0;return <article className="cx-card cx-inv" key={i.id}>
      <div className="cx-card-head"><div><small className="cx-kicker">{i.category} · {i.reference}</small><h3>{i.name}</h3></div><Pill s={i.status}/></div>
      <dl><div><dt>Project / property</dt><dd>{i.project?.name||i.property?.title||'—'}</dd></div><div><dt>Started</dt><dd>{day(i.start_date)}</dd></div><div><dt>Original amount</dt><dd>{naira(i.principal_kobo)}</dd></div><div><dt>Payment plan</dt><dd>{i.payment_plan}</dd></div>
       <div><dt>Amount paid</dt><dd>{naira(i.paid_kobo)}</dd></div><div><dt>Outstanding</dt><dd>{naira(Math.max(Number(i.principal_kobo)-Number(i.paid_kobo),0))}</dd></div><div><dt>Next due</dt><dd>{i.next_due?naira(i.next_due.amount_kobo)+' on '+day(i.next_due.due_date):'Nothing due'}</dd></div><div><dt>Allocation</dt><dd>{i.allocation?i.allocation.reference+' ('+i.allocation.status+')':'Not allocated yet'}</dd></div></dl>
      <span className="cx-bar" aria-label={pct+'% paid'}><i style={{width:pct+'%'}}/></span>
      {i.milestones.length>0&&<><h4>Project milestones</h4><ol className="cp-milestones">{i.milestones.map(m=><li key={m.title} className={m.status}><b>{m.title}</b><small>{m.completed_on?'Done '+day(m.completed_on):m.due_on?'Due '+day(m.due_on):''} · {m.status.replace('_',' ')}</small></li>)}</ol></>}
      <div className="cp-contract"><h4>Contractual terms</h4><p>{i.contract_terms||'Your signed contract is the reference. Ask support for a copy if it is not in My Documents.'}</p>
       {i.documented_guarantee&&<p><b>Documented benefit:</b> {i.documented_guarantee}</p>}</div>
      <Projections investment={i} assumptions={data.assumptions}/>
     </article>})}
    </section>}

    {tab==='applications'&&<section className="cx-list">
     <div className="cp-actions-row"><a className="cx-btn" href={PORTAL+'/applications'}>Start a new application</a></div>
     {!data.applications.length?<Empty title="No applications yet" body="Choose Develop, Incubate or Grow to start. Your progress is saved as you go."/>
     :data.applications.map(a=><article className="cx-card cx-inv" key={a.id}>
      <div className="cx-card-head"><div><small className="cx-kicker">{productOf[a.kind]||a.kind} · {a.reference||a.id.slice(0,8).toUpperCase()}</small><h3>{a.answers?.property_choice||a.answers?.estate_name||productOf[a.kind]||'Application'}</h3></div><Pill s={a.status}/></div>
      {a.status==='info_required'&&a.decision_reason&&<p className="cp-alert warn"><b>Landshop needs more information:</b> {a.decision_reason}</p>}
      {a.status==='draft'&&a.answers?.correction_request&&<p className="cp-alert warn"><b>Landshop reopened this application so you can correct it.</b> Open it, make the change and submit it again.</p>}
      {a.status==='rejected'&&a.decision_reason&&<p className="cp-alert"><b>Reason:</b> {a.decision_reason}</p>}
      <ol className="cp-timeline">{historyOf(a.id).map((h,i)=><li key={i}><b>{statusLabel[h.new_status]||h.new_status}</b><small>{day(h.created_at)}{h.reason?' · '+h.reason:''}</small></li>)}
       {!historyOf(a.id).length&&<li><b>{statusLabel[a.status]||a.status}</b><small>{day(a.created_at)}</small></li>}</ol>
      <ApplicationActions id={a.id} status={a.status} kind={a.kind}/>
     </article>)}
    </section>}

    {tab==='properties'&&<section className="cx-list">
     {!properties.length?<Empty title="No properties allocated yet" body="Properties and plots appear here once they are allocated to you under an investment or allocation programme."/>
     :properties.map(p=><article className="cx-card" key={p.key}><div className="cx-card-head"><div><small className="cx-kicker">{p.ref}</small><h3>{p.title}</h3><p className="cx-muted">{p.sub}{p.peg?' · Plot / peg '+p.peg:''}</p></div><Pill s={p.status}/></div></article>)}
    </section>}

    {tab==='documents'&&<DocumentCenter userId={u.id} initial={data.documents} onPhoto={setPhoto}/>}

    {tab==='account'&&<section className="cx-card cx-account cp-account">
     <div className="cx-photo"><Avatar name={u.fullName} photo={photo} size={150}/><button type="button" className="cx-btn cx-btn-small" onClick={()=>open('documents')}>{photo?'Change photo':'Add passport photo'}</button></div>
     <div><dl className="cx-profile">{[['Customer ID',data.identity?.customer_ref||'Issued with your referral code'],['Referral code',code||'—'],['Email',u.email],['Registered',day(u.joined)],['KYC',kycLabel(u.kyc)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <ProfileForm user={u} address={data.address} correction={data.corrections.find(c=>c.scope==='profile')}/><div className="cx-account-actions"><SecureSignOut/></div></div>
    </section>}

    {tab==='referrals'&&<section className="cx-card cx-referral">
     {data.stats&&<div className="cx-stats cp-stats cp-ref-stats">{[['Direct referrals',data.stats.direct],['Network members',data.stats.network],['Active',data.stats.active],['Pending',data.stats.pending],['Approved applications',data.stats.approved_applications],['Eligible rewards',naira(data.stats.eligible_rewards_kobo)],['Paid rewards',naira(data.stats.paid_rewards_kobo)]].map(([k,v],i)=><article key={String(k)} style={{['--i' as string]:i}}><small>{k}</small><strong>{v}</strong></article>)}</div>}
     {data.identity?.upline&&<p className="cp-upline">Your direct upline: <b>{data.identity.upline.name}</b> ({data.identity.upline.code}) <button type="button" className="cx-link" onClick={()=>open('tree')}>See your tree</button></p>}
     <ReferralToolkit code={code} summary={null} rewards={data.rewards} compact/>
    </section>}

    {tab==='tree'&&<ReferralTree me={{code:code||'',name:u.fullName,photo}}/>}

    {tab==='earnings'&&<>
     <section className="cx-stats cp-stats">{[['Available',data.wallet?naira(data.wallet.available):'—'],['Pending approval',data.wallet?naira(data.wallet.pending):'—'],['Lifetime earned',data.wallet?naira(data.wallet.lifetime):'—'],['Paid out',data.wallet?naira(data.wallet.paid):'—']].map(([k,v],i)=><article key={k} style={{['--i' as string]:i}}><span className="cx-stat-icon"><Icon d={I.wallet}/></span><small>{k}</small><strong>{v}</strong></article>)}</section>
     <section className="cx-card"><h3>Reward history</h3>{data.rewards.length?<div className="cp-table-wrap"><table className="cx-table"><thead><tr><th>Date</th><th>Description</th><th>Status</th><th>Amount</th></tr></thead><tbody>{data.rewards.map(r=><tr key={r.id}><td>{day(r.created_at)}</td><td>{r.description||'Referral reward'}</td><td><Pill s={r.status}/></td><td>{naira(r.amount_kobo)}</td></tr>)}</tbody></table></div>
      :<p className="cx-muted">Rewards appear here only after Landshop approves them under its published reward rules.</p>}</section>
    </>}

    {tab==='transactions'&&<section className="cx-card"><h3>Payment history</h3>
     {(()=>{const rows=[...data.investmentPayments.map(p=>({id:p.id,at:p.paid_at,desc:'Investment payment · '+(invest.find(i=>i.id===p.investment_id)?.reference||''),ref:p.reference,method:p.method,amount:p.amount_kobo,status:p.reversed_at?'reversed':'paid'})),
       ...data.gatewayPayments.filter(g=>!data.investmentPayments.some(p=>p.reference===g.reference)).map(g=>({id:g.id,at:g.verified_at||g.created_at,desc:g.purpose,ref:g.reference,method:'Paystack',amount:g.amount_kobo,status:g.verified_at?'paid':g.status}))].sort((a,b)=>b.at.localeCompare(a.at));
      return rows.length?<div className="cp-table-wrap"><table className="cx-table"><thead><tr><th>Date</th><th>Description</th><th>Reference</th><th>Method</th><th>Status</th><th>Amount</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{day(r.at)}</td><td>{r.desc}</td><td>{r.ref}</td><td>{r.method}</td><td><Pill s={r.status}/></td><td>{naira(r.amount)}</td></tr>)}</tbody></table></div>
       :<p className="cx-muted">No payments recorded yet.</p>})()}
     {outstanding>0&&<p className="cp-alert">Outstanding obligations: <b>{naira(outstanding)}</b>{overdue>0?<>, of which <b>{naira(overdue)}</b> is overdue</>:null}.</p>}
    </section>}

    {tab==='notifications'&&<NotificationsList initial={data.notifications} onRead={n=>setUnread(n)}/>}

    {tab==='support'&&<section className="cx-card"><div className="cx-card-head"><h3>Customer support</h3><a className="cx-btn" href={PORTAL+'/support'}>New support request</a></div>
     {data.tickets.length?<div className="cp-table-wrap"><table className="cx-table"><thead><tr><th>Ticket</th><th>Subject</th><th>Status</th><th>Opened</th><th>Updated</th></tr></thead><tbody>{data.tickets.map(t=><tr key={t.id}><td>{t.ticket_number}</td><td>{t.subject}</td><td><Pill s={t.status}/></td><td>{day(t.created_at)}</td><td>{day(t.updated_at)}</td></tr>)}</tbody></table></div>:<p className="cx-muted">You have no support requests.</p>}
     <p className="cx-muted">You can also email <a href="mailto:care@landshopnigeria.com">care@landshopnigeria.com</a> or <a href={ADVISOR} target="_blank" rel="noopener noreferrer">chat with an advisor</a>.</p>
    </section>}

    {tab==='kyc'&&<section className="cx-card"><h3>Profile and KYC</h3>
     <dl className="cx-profile">{[['Verification status',kycLabel(u.kyc)],['Last submission',data.kyc?day(data.kyc.created_at)+' ('+(statusLabel[data.kyc.status]||data.kyc.status)+')':'None yet'],['Reviewed',data.kyc?.reviewed_at?day(data.kyc.reviewed_at):'—']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
     <div className="cx-account-actions"><a className="cx-btn" href="/dashboard/kyc">{u.kyc==='approved'?'View my verification':'Complete my verification'}</a><button type="button" className="cx-btn cx-btn-ghost" onClick={()=>open('documents')}>Upload documents</button></div>
     <p className="cx-muted">Your identity documents are stored privately. Only Landshop reviewers with permission can open them, and every access is logged.</p>
    </section>}

    {tab==='security'&&<SecurityPanel email={u.email} emailVerified={u.emailVerified} lastSignIn={u.lastSignIn}/>}
   </main>
  </div>
 </div>;
}
