'use client';
import {sessionUser} from '../../../../packages/shared/session-user';
import {useEffect,useMemo,useRef,useState,type ChangeEvent,type PointerEvent} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import ReferralToolkit from './ReferralToolkit';
import SecureSignOut from './account/SecureSignOut';

/**
 * Customer dashboard, owner round 4 (16 Dec 2026).
 * Sidebar: Overview, My investment, My account, Referral, Earnings. Content shows only for the item clicked.
 * Orange icons and buttons that turn Landshop green on hover. The avatar is the customer's passport photo.
 */
type App={id:string;kind:string;status:string;created_at:string;answers:Record<string,string>|null};
type Payment={id:string;amount_kobo:number;purpose:string;status:string;verified_at:string|null;created_at:string};
type Wallet={available:number;pending:number;lifetime:number}|null;
type Referral={code:string|null;summary:{total_referrals:number;email_verified:number;kyc_verified:number;approved_applications:number}|null;activity:never[]|unknown[];rewards:{id:string;created_at:string;description:string|null;status:string;direction:string;amount_kobo:number;source_transaction_id?:string|null;approved_at?:string|null}[]};
type User={fullName:string;email:string;username:string;kyc:string;photo:string|null;joined:string};
type Tab='overview'|'investment'|'account'|'referral'|'earnings';

const PORTAL='https://portal.landshopnigeria.com';
const ADVISOR='https://wa.me/2348188866772?text='+encodeURIComponent('Hello, I would like to speak to a Landshop advisor.');
const tabs:{id:Tab;label:string;icon:string}[]=[
 {id:'overview',label:'Overview',icon:'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'},
 {id:'investment',label:'My investment',icon:'M4 20V10m6 10V4m6 16v-7m4 7V8'},
 {id:'account',label:'My account',icon:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM3.5 21a8.5 8.5 0 0 1 17 0'},
 {id:'referral',label:'Referral',icon:'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 4 6'},
 {id:'earnings',label:'Earnings',icon:'M3 7h18v13H3zM3 7l2-3h14l2 3M16 13.5h2'}
];
const productOf:Record<string,string>={develop_land:'Develop land',develop_house:'Develop house',incubate:'Incubate slot',beta_mortgage:'Beta Mortgage',mortgage_xtra:'Mortgage Xtra',inspection:'Inspection'};
const stages=['Started','Submitted','In review','Approved','Active'];
const stageOf=(status:string)=>({draft:0,submitted:1,under_review:2,in_review:2,reviewing:2,approved:3,active:4,completed:4} as Record<string,number>)[status]??1;
const naira=(kobo:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(kobo/100);
const nairaWhole=(n:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(n);
const day=(iso:string)=>new Date(iso).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'});
const amountOf=(a:App)=>Number(a.answers?.investment_amount||a.answers?.property_amount||a.answers?.mortgage_amount||0)||0;
const durationOf=(a:App)=>a.answers?.investment_duration?a.answers.investment_duration+' years':a.answers?.payment_plan||'';
function Icon({d,size=19}:{d:string;size?:number}){return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>}
function Avatar({user,size}:{user:User;size:number}){
 return user.photo?<img className="cx-avatar" src={user.photo} alt={user.fullName} width={size} height={size} style={{width:size,height:size}}/>
  :<span className="cx-avatar cx-avatar-empty" style={{width:size,height:size,fontSize:size*.4}} aria-label="No passport photo yet">{user.fullName.slice(0,1).toUpperCase()}</span>;
}


/** Small live payments graph (owner round 5): Google-style line and soft area, drawn in on load, with a pulsing
 *  latest point and a hover / touch read-out. Uses only verified payments. Range 6M or 1Y. */
function PaymentsTrend({payments}:{payments:Payment[]}){
 const [range,setRange]=useState<6|12>(6),[hover,setHover]=useState<number|null>(null);
 const box=useRef<HTMLDivElement>(null);
 const months=useMemo(()=>{const out:{label:string;long:string;total:number}[]=[];const now=new Date();for(let i=range-1;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);out.push({label:d.toLocaleDateString('en-NG',{month:'short'}),long:d.toLocaleDateString('en-NG',{month:'long',year:'numeric'}),total:payments.filter(p=>p.verified_at&&new Date(p.verified_at).getMonth()===d.getMonth()&&new Date(p.verified_at).getFullYear()===d.getFullYear()).reduce((s,p)=>s+p.amount_kobo,0)})}return out},[payments,range]);
 const W=600,H=150,P=8,top=Math.max(1,...months.map(m=>m.total))*1.15;
 const pts=months.map((m,i)=>({x:P+i*(W-2*P)/(months.length-1),y:H-P-(m.total/top)*(H-2*P)}));
 let d='M'+pts[0].x+' '+pts[0].y;
 for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],cx=(a.x+b.x)/2;d+=' C'+cx+' '+a.y+' '+cx+' '+b.y+' '+b.x+' '+b.y}
 const area=d+' L'+pts[pts.length-1].x+' '+(H-P)+' L'+pts[0].x+' '+(H-P)+' Z';
 const total=months.reduce((s,m)=>s+m.total,0),last=months[months.length-1].total,prev=months[months.length-2].total;
 const delta=prev?Math.round((last-prev)/prev*100):null;
 const len=Math.round(pts.reduce((s,p,i)=>i?s+Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y)*1.25:0,0))+20;
 const move=(e:PointerEvent<HTMLDivElement>)=>{const r=box.current?.getBoundingClientRect();if(!r)return;const x=(e.clientX-r.left)/r.width*W;let best=0;pts.forEach((p,i)=>{if(Math.abs(p.x-x)<Math.abs(pts[best].x-x))best=i});setHover(best)};
 const h=hover==null?null:pts[hover];
 return <article className="cx-card cx-trend-card">
  <div className="cx-trend-head"><div><h3>Payments</h3>
   <div className="cx-trend-total"><strong>{naira(hover==null?total:months[hover].total)}</strong>
    {hover==null?(delta!=null&&<span className={'cx-trend-delta'+(delta<0?' down':'')}>{delta>=0?'▲':'▼'} {Math.abs(delta)}% this month</span>):<span className="cx-trend-sub">{months[hover].long}</span>}</div>
   <span className="cx-trend-sub">{hover==null?'Verified payments, last '+(range===6?'6 months':'12 months'):'Verified payments in the month'}</span></div>
   <div className="cx-range" role="group" aria-label="Graph range">{([6,12] as const).map(r=><button key={r} type="button" className={range===r?'on':''} aria-pressed={range===r} onClick={()=>{setRange(r);setHover(null)}}>{r===6?'6M':'1Y'}</button>)}</div>
  </div>
  <div className="cx-trend" ref={box} onPointerMove={move} onPointerDown={move} onPointerLeave={()=>setHover(null)} role="img" aria-label={'Verified payments over the last '+range+' months: '+months.map(m=>m.label+' '+naira(m.total)).join(', ')}>
   <svg viewBox={'0 0 '+W+' '+H} preserveAspectRatio="none" key={range}>
    <defs><linearGradient id="cxArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f26b10" stopOpacity=".28"/><stop offset="1" stopColor="#f26b10" stopOpacity="0"/></linearGradient></defs>
    <g className="grid">{[0.25,0.5,0.75].map(f=><line key={f} x1={0} x2={W} y1={P+f*(H-2*P)} y2={P+f*(H-2*P)} vectorEffect="non-scaling-stroke"/>)}</g>
    <path className="area" d={area} fill="url(#cxArea)"/>
    <path className="line" d={d} style={{['--len' as string]:len}} vectorEffect="non-scaling-stroke"/>
    {h?<line className="cursor" x1={h.x} x2={h.x} y1={0} y2={H} vectorEffect="non-scaling-stroke"/>:null}
   </svg>
   {h?<span className="cx-dot hot" style={{left:(h.x/W*100)+'%',top:(h.y/H*100)+"%"}}/>:<><span className="cx-dot pulse" style={{left:(pts[pts.length-1].x/W*100)+'%',top:(pts[pts.length-1].y/H*100)+"%"}}/><span className="cx-dot live" style={{left:(pts[pts.length-1].x/W*100)+'%',top:(pts[pts.length-1].y/H*100)+"%"}}/></>}
   {h&&<span className="cx-tip" style={{left:(h.x/W*100)+'%'}}>{naira(months[hover!].total)}<small>{months[hover!].label}</small></span>}
  </div>
  <div className="cx-trend-labels">{months.map((m,i)=><span key={m.long} style={range===12&&(months.length-1-i)%2?{visibility:'hidden'}:undefined}>{m.label}</span>)}</div>
  {total===0&&<p className="cx-muted">Your payments will show here as they are confirmed.</p>}
 </article>;
}

export default function CustomerDashboard({brand,user,applications,payments,wallet,referral,preview=false}:{brand:{home:string;logo:string};user:User;applications:App[];payments:Payment[];wallet:Wallet;referral:Referral;preview?:boolean}){
 const {home:HOME,logo:LOGO}=brand;
 const [tab,setTab]=useState<Tab>('overview'),[menu,setMenu]=useState(false),[photo,setPhoto]=useState(user.photo),[photoMsg,setPhotoMsg]=useState('');
 useEffect(()=>{const h=window.location.hash.slice(1) as Tab;if(tabs.some(t=>t.id===h))setTab(h)},[]);
 const open=(t:Tab)=>{setTab(t);setMenu(false);history.replaceState(null,'','#'+t);window.scrollTo({top:0,behavior:'smooth'})};
 const me={...user,photo};
 const paid=payments.filter(p=>p.verified_at).reduce((s,p)=>s+p.amount_kobo,0);
 const roi=payments.filter(p=>p.verified_at&&/roi|return|dividend/i.test(p.purpose)).reduce((s,p)=>s+p.amount_kobo,0);
 const investments=applications.filter(a=>a.kind!=='inspection');
 const committed=investments.reduce((s,a)=>s+amountOf(a),0);
 const progress=committed>0?Math.min(100,Math.round(paid/100/committed*100)):investments.length?Math.round(Math.max(...investments.map(a=>stageOf(a.status)))/4*100):0;
 const lead=investments[0];
 const duration=lead?durationOf(lead)||'Set in your plan':'No plan yet';
 const activity=[...applications.map(a=>({at:a.created_at,text:(productOf[a.kind]||'Application')+(a.status==='draft'?' started':' submitted')})),...payments.filter(p=>p.verified_at).map(p=>({at:p.verified_at!,text:'Payment of '+naira(p.amount_kobo)+' received'}))].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,6);
 const draft=applications.find(a=>a.status==='draft');
 async function uploadPhoto(e:ChangeEvent<HTMLInputElement>){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880){setPhotoMsg('Choose a JPG, PNG or WEBP photo under 5 MB.');return}
  if(preview){setPhoto(URL.createObjectURL(file));setPhotoMsg('Photo updated (preview only).');return}
  if(!draft){setPhotoMsg('Your passport photo is added in your application form.');return}
  try{
   const db=createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',secure:true,sameSite:'lax'}});
   const {data:{user:me}}=await sessionUser(db);if(!me)throw Error('Please sign in again.');
   const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
   const path=me.id+'/'+draft.id+'/passport_photo-'+crypto.randomUUID()+'.'+ext;
   const up=await db.storage.from('landshop-applications').upload(path,file,{upsert:false,contentType:file.type});if(up.error)throw up.error;
   const rec=await db.from('application_documents').insert({application_id:draft.id,applicant_id:me.id,document_type:'passport_photo',object_path:path});if(rec.error)throw rec.error;
   setPhoto(URL.createObjectURL(file));setPhotoMsg('Your passport photo has been saved.');
  }catch{setPhotoMsg('We could not save your photo. Please try again.')}
 }
 const title=tabs.find(t=>t.id===tab)!.label;
 return <div className="cx-shell">
  <aside className={'cx-side'+(menu?' open':'')}>
   <a className="cx-logo" href={HOME} aria-label="Landshop homepage"><img src={LOGO} alt="Landshop" width={150} height={62}/></a>
   <nav aria-label="Customer dashboard">{tabs.map(t=><button type="button" key={t.id} className={tab===t.id?'on':''} aria-current={tab===t.id?'page':undefined} onClick={()=>open(t.id)}><Icon d={t.icon}/><span>{t.label}</span></button>)}</nav>
   <div className="cx-side-foot"><a className="cx-btn cx-advisor" href={ADVISOR} target="_blank" rel="noopener noreferrer"><Icon d="M4 14v-3a8 8 0 0 1 16 0v3M4 14H2v5h4v-6H4Zm16 0h2v5h-4v-6h2Z" size={17}/>Speak to an advisor</a></div>
  </aside>
  {menu&&<button type="button" className="cx-scrim" aria-label="Close menu" onClick={()=>setMenu(false)}/>}
  <div className="cx-main">
   <header className="cx-top">
    <button type="button" className="cx-menu" aria-label="Open menu" onClick={()=>setMenu(true)}><Icon d="M4 7h16M4 12h16M4 17h16"/></button>
    <a className="cx-top-logo" href={HOME} aria-label="Landshop homepage"><img src={LOGO} alt="Landshop" width={110} height={46}/></a>
    <h1>{title}</h1>
    <button type="button" className="cx-avatar-btn" aria-label="Open my account" onClick={()=>open('account')}><Avatar user={me} size={40}/></button>
   </header>
   <main className="cx-content" key={tab}>
    {tab==='overview'&&<>
     <section className="cx-hello"><div><p>Welcome back,</p><h2>{user.fullName.split(' ')[0]}</h2></div><a className="cx-btn" href={PORTAL+'/applications'}>Start a new application</a></section>
     <section className="cx-stats">
      {[['Paid',naira(paid),'M3 7h18v13H3zM16 13.5h2'],['ROI earned',naira(roi),'M4 17l6-6 4 4 6-7M14 8h6v6'],['Progress',progress+'%','M12 3a9 9 0 1 0 9 9M12 7v5l3 3'],['Duration',duration,'M4 5h16v15H4zM8 3v4m8-4v4M4 10h16']].map(([k,v,d],i)=><article key={k} style={{['--i' as string]:i}}><span className="cx-stat-icon"><Icon d={d}/></span><small>{k}</small><strong>{v}</strong>{k==='Progress'&&<span className="cx-bar"><i style={{width:progress+'%'}}/></span>}</article>)}
     </section>
     <section className="cx-grid">
      <PaymentsTrend payments={payments}/>
      <article className="cx-card"><h3>Recent activity</h3>
       {activity.length?<ul className="cx-activity">{activity.map((x,i)=><li key={i}><span/><div><strong>{x.text}</strong><small>{day(x.at)}</small></div></li>)}</ul>:<p className="cx-muted">Your activity will show here.</p>}
      </article>
     </section>
     <section className="cx-card"><div className="cx-card-head"><h3>My portfolio and applications</h3><button type="button" className="cx-link" onClick={()=>open('investment')}>View all</button></div>
      {investments.length?<div className="cx-portfolio">{investments.slice(0,3).map(a=><div key={a.id}><strong>{productOf[a.kind]||'Application'}</strong><small>{day(a.created_at)} · {stages[stageOf(a.status)]}</small><span className="cx-bar"><i style={{width:(stageOf(a.status)+1)*20+'%'}}/></span></div>)}</div>:<p className="cx-muted">You have no applications yet.</p>}
     </section>
    </>}
    {tab==='investment'&&<section className="cx-list">
     {investments.length?investments.map(a=>{const s=stageOf(a.status);const amount=amountOf(a);return <article className="cx-card cx-inv" key={a.id}>
      <div className="cx-card-head"><div><small className="cx-kicker">{productOf[a.kind]||'Application'}</small><h3>{a.answers?.property_choice||a.answers?.project||a.answers?.estate||productOf[a.kind]||'My investment'}</h3></div><span className={'cx-pill s'+s}>{stages[s]}</span></div>
      <dl><div><dt>Started</dt><dd>{day(a.created_at)}</dd></div><div><dt>Amount</dt><dd>{amount?nairaWhole(amount):'To confirm'}</dd></div><div><dt>Duration</dt><dd>{durationOf(a)||'To confirm'}</dd></div><div><dt>Reference</dt><dd>{a.id.slice(0,8).toUpperCase()}</dd></div></dl>
      <ol className="cx-steps">{stages.map((x,i)=><li key={x} className={i<=s?'done':''}><span>{i+1}</span>{x}</li>)}</ol>
      {a.status==='draft'&&<a className="cx-btn" href={PORTAL+'/applications/'+(a.answers?.form_slug||'')}>Continue application</a>}
     </article>}):<article className="cx-card cx-empty"><h3>No investments yet.</h3><p>Choose Develop, Incubate or Grow to start.</p><a className="cx-btn" href={PORTAL+'/applications'}>Start an application</a></article>}
    </section>}
    {tab==='account'&&<section className="cx-card cx-account">
     <div className="cx-photo"><Avatar user={me} size={150}/>
      <label className="cx-btn cx-btn-small">{photo?'Change passport photo':'Upload passport photo'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} hidden/></label>
      <p className="cx-muted" role="status">{photoMsg||'Use a clear passport photograph.'}</p>
     </div>
     <dl className="cx-profile">{[['Full name',user.fullName],['Username',user.username||'Not set'],['Email',user.email],['Verification',user.kyc==='approved'?'Verified':user.kyc==='not_started'?'Not started':'In progress'],['Member since',day(user.joined)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      <div className="cx-account-actions"><a className="cx-btn" href="/dashboard/kyc">Verify my identity</a><a className="cx-btn cx-btn-ghost" href={PORTAL+'/update-password'}>Change password</a><SecureSignOut/></div>
     </dl>
    </section>}
    {tab==='referral'&&<section className="cx-card cx-referral"><ReferralToolkit code={referral.code} summary={referral.summary} activity={referral.activity as never[]} rewards={referral.rewards}/></section>}
    {tab==='earnings'&&<>
     <section className="cx-stats">{[['ROI earned',naira(roi)],['Referral earnings',wallet?naira(wallet.lifetime):'Unavailable'],['Available',wallet?naira(wallet.available):'Unavailable'],['Pending',wallet?naira(wallet.pending):'Unavailable']].map(([k,v],i)=><article key={k} style={{['--i' as string]:i}}><span className="cx-stat-icon"><Icon d="M4 17l6-6 4 4 6-7M14 8h6v6"/></span><small>{k}</small><strong>{v}</strong></article>)}</section>
     <section className="cx-card"><h3>Earnings history</h3>
      {referral.rewards.length?<table className="cx-table"><thead><tr><th>Date</th><th>Description</th><th>Status</th><th>Amount</th></tr></thead><tbody>{referral.rewards.map(r=><tr key={r.id}><td>{day(r.created_at)}</td><td>{r.description||'Referral reward'}</td><td>{r.status}</td><td>{naira(r.amount_kobo)}</td></tr>)}</tbody></table>
       :<p className="cx-muted">Returns on your investment and referral rewards will show here once they are paid.</p>}
     </section>
    </>}
   </main>
  </div>
 </div>;
}
