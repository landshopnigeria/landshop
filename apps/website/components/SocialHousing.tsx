'use client';
import Link from 'next/link';
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type FormEvent,type ReactNode} from 'react';
import ApprovedArrow from './ApprovedArrow';
import {
 growOptions,nigerianStates,productLogos,socialProjects,solutionPages,
 type ProjectKind,type SocialProject,type SolutionSlug
} from '../lib/social-housing';

/* ---------- Lead delivery: every form lands in the existing enquiry queue. ---------- */
type LeadTopic='Develop'|'Incubate'|'Grow'|'Property Inspection'|'Mortgage Guidance'|'Other';
async function sendLead(topic:LeadTopic,fields:{name:string;email:string;phone?:string;summary:string}){
 const message=(fields.summary+' (Sent from '+(typeof location!=='undefined'?location.pathname:'website')+')').slice(0,2900);
 const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({full_name:fields.name,email:fields.email,phone:fields.phone||'',topic,message:message.length<20?message+' Website request.':message,consent:true,website:''})});
 const body=await response.json().catch(()=>({}));
 if(!response.ok&&response.status!==409)throw new Error(typeof body?.message==='string'?body.message:'Please try again.');
}
const MEET_KEY='landshop:meet-you:v1';
type Meet={first:string;phone:string;email:string};
const readMeet=():Meet|null=>{try{const v=JSON.parse(localStorage.getItem(MEET_KEY)||'null');return v&&v.first&&v.email?v:null}catch{return null}};

/* ---------- Dialog ---------- */
export function Dialog({title,intro,onClose,children,labelId}:{title:string;intro?:string;onClose:()=>void;children:ReactNode;labelId:string}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};
  window.addEventListener('keydown',onKey);
  const first=ref.current?.querySelector<HTMLElement>('input,select,textarea,button:not(.ls-sh-close)');
  first?.focus();
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  return()=>{window.removeEventListener('keydown',onKey);document.body.style.overflow=overflow;previous?.focus?.()};
 },[onClose]);
 return <div className="ls-sh-modal" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="ls-sh-dialog" role="dialog" aria-modal="true" aria-labelledby={labelId} ref={ref}>
   <button type="button" className="ls-sh-close" aria-label="Close" onClick={onClose}>×</button>
   <h2 id={labelId}>{title}</h2>{intro&&<p>{intro}</p>}
   {children}
  </div>
 </div>;
}
function Field({label,children}:{label:string;children:ReactNode}){return <label className="ls-sh-field"><span>{label}</span>{children}</label>}
function TextInput(props:React.InputHTMLAttributes<HTMLInputElement>&{prefix?:string}){
 const {prefix,...rest}=props;
 return <span className="ls-sh-input">{prefix&&<b className="r3-prefix">{prefix}</b>}<input {...rest}/></span>;
}

/* ---------- "Let's meet you": asked once per device before the first action. ---------- */
type MeetContext={gate:(after:(m:Meet)=>void)=>void;done:(title:string,text:string)=>void};
const MeetCtx=createContext<MeetContext|null>(null);
export function useMeet(){const c=useContext(MeetCtx);if(!c)throw new Error('MeetProvider missing');return c}
export function MeetProvider({children,topic}:{children:ReactNode;topic:LeadTopic}){
 const [pending,setPending]=useState<null|((m:Meet)=>void)>(null);
 const [thanks,setThanks]=useState<null|{title:string;text:string}>(null);
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 const gate=useCallback((after:(m:Meet)=>void)=>{const known=readMeet();if(known)after(known);else setPending(()=>after)},[]);
 const done=useCallback((title:string,text:string)=>setThanks({title,text}),[]);
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();const f=new FormData(e.currentTarget);
  const meet={first:String(f.get('first')||'').trim(),phone:String(f.get('phone')||'').trim(),email:String(f.get('email')||'').trim()};
  setBusy(true);setError('');
  try{await sendLead(topic,{name:meet.first,email:meet.email,phone:meet.phone,summary:'Let’s meet you form: '+meet.first+' would like to hear about '+topic+'.'})}
  catch(err){setBusy(false);setError(err instanceof Error?err.message:'Please try again.');return}
  try{localStorage.setItem(MEET_KEY,JSON.stringify(meet))}catch{}
  setBusy(false);const next=pending;setPending(null);next?.(meet);
 };
 const value=useMemo(()=>({gate,done}),[gate,done]);
 return <MeetCtx.Provider value={value}>{children}
  {pending&&<Dialog labelId="ls-meet-title" title="Let's meet you." intro="So our team can follow up on what you choose. We'll only use this to help you." onClose={()=>setPending(null)}>
   <form onSubmit={submit}>
    {error&&<p className="ls-sh-error" role="alert">{error}</p>}
    <Field label="First name"><TextInput name="first" required maxLength={60} autoComplete="given-name"/></Field>
    <Field label="Phone number"><TextInput name="phone" type="tel" required maxLength={20} autoComplete="tel"/></Field>
    <Field label="Email"><TextInput name="email" type="email" required maxLength={120} autoComplete="email"/></Field>
    <button className="ls-sh-btn ls-sh-btn-primary" disabled={busy}>{busy?'Please wait…':'Continue'}</button>
   </form>
  </Dialog>}
  {thanks&&<Dialog labelId="ls-thanks-title" title={thanks.title} intro={thanks.text} onClose={()=>setThanks(null)}>
   <button type="button" className="ls-sh-btn ls-sh-btn-primary" onClick={()=>setThanks(null)}>Done</button>
  </Dialog>}
 </MeetCtx.Provider>;
}

/* ---------- Project card ---------- */
export function ProjectCard({p,solution}:{p:SocialProject;solution?:SolutionSlug}){
 const sold=p.status==='Sold out';
 const showBadge=p.badge&&p.kind==='House'&&solution!=='develop'||(p.badge&&!solution);
 return <Link className="ls-sh-card" href={'/projects/'+p.slug}>
  <div className="ls-sh-card-media"><img src={p.image} alt={p.name} loading="lazy" decoding="async"/>{showBadge&&<span className="ls-sh-badge">{p.badge}</span>}</div>
  <div className="ls-sh-card-body">
   <div className="ls-sh-chips"><span className="ls-sh-chip">{p.kind}</span><span className={'ls-sh-chip'+(sold?' sold':'')}>{p.status}</span></div>
   <h3>{p.name}</h3>
   <p className="ls-sh-card-loc">{p.location}</p>
   {p.detail&&<p className="ls-sh-card-detail">{p.detail}</p>}
   <p className="ls-sh-card-price"><span>{p.price}</span>{solution==='incubate'&&!sold&&typeof p.slotsLeft==='number'&&<small>{p.slotsLeft} of 20 slots left</small>}</p>
  </div>
 </Link>;
}

/* ---------- Decisions open each product's own multi-step form in the portal. ---------- */
export const PORTAL_FORMS='https://portal.landshopnigeria.com/applications/';
const decisions:Record<SolutionSlug,{title:string;text:string;forms:[string,string,string][]}>={
 develop:{title:'Ready to own?',text:'Choose your form. Each one takes a few minutes and creates your Landshop account, so you can follow your plot from your dashboard.',
  forms:[['Book a plot of land','develop-land','Land subscription form'],['Book a house','develop-house','House subscription form'],['Book an inspection','develop-inspection','Site inspection form']]},
 incubate:{title:'Ready to own together?',text:'Fill in the Incubate subscription form. It creates your Landshop account, so you can follow your slot from your dashboard.',
  forms:[['Reserve a slot','incubate-investment','Incubate subscription form']]},
 grow:{title:'Ready to apply?',text:'Choose your mortgage form. Each one creates your Landshop account, so you can follow your application from your dashboard.',
  forms:[['Apply for Beta Mortgage','beta-mortgage','For homes being built'],['Apply for Mortgage Xtra','mortgage-xtra','For homes ready to move in'],['Book an inspection','mortgage-xtra-inspection','Mortgage Xtra inspection form']]}
};
const formFor=(slug:SolutionSlug)=>PORTAL_FORMS+decisions[slug].forms[0][1];

/* ---------- Develop, Incubate and Grow pages ---------- */
export function SolutionPage({slug}:{slug:SolutionSlug}){
 return <MeetProvider topic={slug==='develop'?'Develop':slug==='incubate'?'Incubate':'Grow'}><SolutionBody slug={slug}/></MeetProvider>;
}
function SolutionBody({slug}:{slug:SolutionSlug}){
 const d=solutionPages[slug];
 const [kind,setKind]=useState<ProjectKind>('House');
 const [savings,setSavings]=useState(false);
 const projects=socialProjects.filter(p=>p.solutions.includes(slug)&&p.kind===kind);
 const action=(a:{label:string;href?:string;action?:'reserve'},primary:boolean)=>a.action==='reserve'
  ?<a className={'ls-sh-btn '+(primary?'ls-sh-btn-orange':'ls-sh-btn-ghost')} href={formFor(slug)}>{a.label} <ApprovedArrow/></a>
  :<Link className={'ls-sh-btn '+(primary?'ls-sh-btn-primary':'ls-sh-btn-ghost')} href={a.href||'#'}>{a.label} <ApprovedArrow/></Link>;
 return <main className="ls-sh-page">
  <section className="ls-sh-hero"><div className="ls-sh-wrap ls-sh-hero-grid">
   <div>
    <img className="ls-sh-hero-logo" src={productLogos[slug]} alt={'Landshop '+d.name} width={190} height={58}/>
    <h1>{d.headline}</h1>
    <p className="ls-sh-hero-line">{d.line}</p>
    <div className="ls-sh-actions">{action(d.heroPrimary,true)}{action(d.heroSecondary,false)}</div>
   </div>
   <div className="ls-sh-hero-photo"><img src={d.image} alt="" fetchPriority="high"/></div>
  </div></section>

  {slug==='grow'&&<section className="ls-sh-section r3-black"><div className="ls-sh-wrap"><div className="ls-sh-options">{growOptions.map(o=><article className="ls-sh-option" key={o.name}><small>{o.kicker}</small><h3>{o.name}</h3><p>{o.text}</p></article>)}</div></div></section>}

  <section className="ls-sh-section r3-mint" id="solution-properties"><div className="ls-sh-wrap">
   <div className="ls-sh-head"><div><p className="ls-sh-kicker">{d.cardsKicker}</p><h2>{d.cardsTitle}</h2><p>{d.cardsIntro}</p></div>
    {d.kinds.length>1&&<div className="ls-sh-tabs" role="tablist" aria-label="Houses or land">{d.kinds.map(k=><button key={k} type="button" role="tab" aria-selected={kind===k} onClick={()=>setKind(k)}>{k==='House'?'Houses':'Land'}</button>)}</div>}
   </div>
   <div className="ls-sh-cards" role="tabpanel">{projects.map(p=><ProjectCard key={p.slug} p={p} solution={slug}/>)}</div>
  </div></section>

  {slug==='grow'&&<section className="ls-sh-section" id="calculate"><div className="ls-sh-wrap">
   <div className="ls-sh-head"><div><p className="ls-sh-kicker">CALCULATE YOUR LOAN</p><h2>What would your home cost you each month?</h2><p>One rate of 9% a year. The loan ends by age 60.</p></div></div>
   <LoanCalculator/>
   <div className="ls-sh-savings" style={{marginTop:28}}><div><h3>No down payment yet?</h3><p>Start a home savings plan with Living Trust and build your 20% month by month.</p></div>
    <button type="button" className="ls-sh-btn ls-sh-btn-orange" onClick={()=>setSavings(true)}>Start my savings plan <ApprovedArrow/></button></div>
   {savings&&<SavingsDialog onClose={()=>setSavings(false)}/>}
  </div></section>}

  <section className="ls-sh-section r3-green"><div className="ls-sh-wrap">
   <div className="ls-sh-head"><div><p className="ls-sh-kicker">HOW IT WORKS</p><h2>{d.stepsTitle}</h2></div></div>
   <div className="ls-sh-steps">{d.steps.map(([t,x],i)=><article className="ls-sh-step" key={t}><span>{i+1}</span><h3>{t}</h3><p>{x}</p></article>)}</div>
  </div></section>

  <section className="ls-sh-section"><div className="ls-sh-wrap">
   <div className="ls-sh-decide" id="decide"><div><p className="ls-sh-kicker">TAKE A DECISION</p><h2>{decisions[slug].title}</h2><p>{decisions[slug].text}</p></div>
    <div className="ls-sh-decide-list">{decisions[slug].forms.map(([label,form,sub])=><a key={form} href={PORTAL_FORMS+form}><span><strong>{label}</strong><small>{sub}</small></span><ApprovedArrow/></a>)}</div></div>
   <div className="ls-sh-cta" style={{marginTop:28}}><div><h2>{d.cta.title}</h2><p>{d.cta.text}</p></div>{d.cta.action==='reserve'
    ?<a className="ls-sh-btn ls-sh-btn-orange" href={formFor(slug)}>{d.cta.label} <ApprovedArrow/></a>
    :<Link className="ls-sh-btn ls-sh-btn-orange" href={d.cta.href||'#'}>{d.cta.label} <ApprovedArrow/></Link>}</div>
   <p className="ls-sh-note">{d.note}</p>
  </div></section>
 </main>;
}

/* ---------- Loan calculator: 9% a year, 20% down, up to 30 years ending by age 60. ---------- */
const RATE=9,DOWN=20,MAX_YEARS=30,END_AGE=60;
const naira=(n:number)=>'N'+Math.round(n).toLocaleString('en-NG');
const digits=(v:string)=>Number(v.replace(/[^0-9]/g,''))||0;
const pmt=(r:number,n:number,pv:number)=>r===0?pv/n:pv*r/(1-Math.pow(1+r,-n));
export function LoanCalculator({initialPrice}:{initialPrice?:number}){
 const [price,setPrice]=useState(initialPrice?initialPrice.toLocaleString('en-NG'):'');
 const [age,setAge]=useState('');const [pay,setPay]=useState('');
 const [option,setOption]=useState<'beta'|'xtra'>('beta');
 const [dialog,setDialog]=useState<null|'report'|'savings'>(null);
 const [sent,setSent]=useState('');
 useEffect(()=>{const q=new URLSearchParams(location.search);const p=Number(q.get('price'));if(p>0)setPrice(p.toLocaleString('en-NG'))},[]);
 const P=digits(price),A=digits(age),M=digits(pay);
 const years=A?Math.max(0,Math.min(MAX_YEARS,END_AGE-A)):0;
 const down=P*DOWN/100,loan=P-down,monthly=years&&loan>0?pmt(RATE/1200,years*12,loan):0;
 const ready=P>0&&A>0&&M>0;
 const share=M?monthly/M:Infinity;
 const status=!ready?{c:'wait',t:'Your status',p:'Fill in the home price, your age and your monthly take-home pay.',next:'report' as const}
  :!years?{c:'no',t:'Not yet',p:'The loan must end by age 60. A younger co-applicant can help.',next:'savings' as const}
  :share<=1/3?{c:'ok',t:'Likely to qualify',p:'Good news. This home fits your income.',next:'report' as const}
  :share<=.45?{c:'close',t:'Close',p:"You're close. A longer term, a co-applicant or a lower price can get you there.",next:'report' as const}
  :{c:'no',t:'Not yet',p:"Not yet, and that's fine. Start saving toward your 20% with a Living Trust home savings plan.",next:'savings' as const};
 const money=(set:(v:string)=>void)=>(e:React.ChangeEvent<HTMLInputElement>)=>{const n=digits(e.target.value);set(n?n.toLocaleString('en-NG'):'')};
 return <div className="ls-sh-calc">
  <ol className="ls-sh-calc-how">
   <li><b>1</b>Tell us the home price, your age and your monthly income.</li>
   <li><b>2</b>See your down payment, your monthly repayment and how many years you can pay.</li>
   <li><b>3</b>Get your free assessment report by email or WhatsApp.</li>
  </ol>
  <div className="ls-sh-panel"><h3>Your details</h3>
   <Field label="Home price"><TextInput prefix="N" inputMode="numeric" value={price} onChange={money(setPrice)} placeholder="0" aria-label="Home price in naira"/></Field>
   <Field label="Your age"><TextInput inputMode="numeric" value={age} onChange={e=>setAge(String(Math.min(99,digits(e.target.value))||''))} placeholder="0" maxLength={2}/></Field>
   <Field label="Your monthly take-home pay"><TextInput prefix="N" inputMode="numeric" value={pay} onChange={money(setPay)} placeholder="0" aria-label="Monthly take-home pay in naira"/></Field>
   <div className="ls-sh-field"><span>Option</span><div className="ls-sh-seg">
    <button type="button" aria-pressed={option==='beta'} onClick={()=>setOption('beta')}><strong>Beta Mortgage</strong><small>Home being built</small></button>
    <button type="button" aria-pressed={option==='xtra'} onClick={()=>setOption('xtra')}><strong>Mortgage Xtra</strong><small>Ready to move in</small></button>
   </div></div>
   <div className="ls-sh-fixed"><span>Down payment<b>20%</b></span><span>Rate<b>9% a year</b></span><span>Ends by<b>Age 60</b></span></div>
  </div>
  <div className="ls-sh-panel" data-r3="result" aria-live="polite"><h3>Your result</h3>
   <div className="ls-sh-result-main"><small>Monthly repayment</small><strong>{naira(monthly)}</strong><p>{years?'for '+years+' years, ending at age '+(A+years):'Fill in your details to see your plan'}</p></div>
   <dl className="ls-sh-result-rows">
    <div><dt>Down payment (20%)</dt><dd>{naira(down)}</dd></div>
    <div><dt>Loan amount</dt><dd>{naira(Math.max(0,loan))}</dd></div>
    <div><dt>Years to pay</dt><dd>{years}</dd></div>
    <div><dt>Yearly repayment</dt><dd>{naira(monthly*12)}</dd></div>
   </dl>
   <div className={'ls-sh-status '+status.c}><strong>{status.t}</strong><p>{status.p}</p></div>
   {sent&&<p className="ls-sh-success" role="status">{sent}</p>}
   <button type="button" className="ls-sh-btn ls-sh-btn-orange" style={{width:'100%'}} onClick={()=>setDialog(status.next)} disabled={!ready&&status.next==='report'}>
    {status.next==='savings'?'Start my savings plan':'Get my assessment report'} <ApprovedArrow/></button>
  </div>
  {dialog==='report'&&<ReportDialog onClose={()=>setDialog(null)} summary={'Assessment report request. '+(option==='beta'?'Beta Mortgage':'Mortgage Xtra')+'. Home price '+naira(P)+', age '+A+', monthly pay '+naira(M)+'. Result: down payment '+naira(down)+', loan '+naira(loan)+', '+years+' years, monthly '+naira(monthly)+', yearly '+naira(monthly*12)+'. Status: '+status.t+'.'} onSent={email=>{setDialog(null);setSent('Your report is on its way to '+email+'.')}}/>}
  {dialog==='savings'&&<SavingsDialog onClose={()=>setDialog(null)}/>}
 </div>;
}
function ReportDialog({onClose,summary,onSent}:{onClose:()=>void;summary:string;onSent:(email:string)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const submit=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);
  const name=String(f.get('name')||'').trim(),email=String(f.get('email')||'').trim(),phone=String(f.get('phone')||'').trim(),wa=f.get('wa')==='on';
  setBusy(true);setError('');
  try{await sendLead('Mortgage Guidance',{name,email,phone,summary:summary+(wa?' Also send on WhatsApp.':'')});onSent(email)}
  catch(err){setError(err instanceof Error?err.message:'Please try again.')}finally{setBusy(false)}};
 return <Dialog labelId="ls-report-title" title="Get your assessment report" intro="We'll send a PDF with your result and a year-by-year repayment table." onClose={onClose}>
  <form onSubmit={submit}>{error&&<p className="ls-sh-error" role="alert">{error}</p>}
   <Field label="Full name"><TextInput name="name" required maxLength={120} autoComplete="name"/></Field>
   <Field label="Email"><TextInput name="email" type="email" required maxLength={120} autoComplete="email"/></Field>
   <Field label="Phone"><TextInput name="phone" type="tel" required maxLength={20} autoComplete="tel"/></Field>
   <label className="ls-sh-check"><input type="checkbox" name="wa"/> Also send it on WhatsApp</label>
   <button className="ls-sh-btn ls-sh-btn-primary" disabled={busy}>{busy?'Sending…':'Send my report'}</button>
  </form>
 </Dialog>;
}
export function SavingsDialog({onClose}:{onClose:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[ok,setOk]=useState(false);
 const submit=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);
  const name=String(f.get('name')||'').trim(),email=String(f.get('email')||'').trim(),phone=String(f.get('phone')||'').trim(),amount=String(f.get('amount')||'');
  setBusy(true);setError('');
  try{await sendLead('Mortgage Guidance',{name,email,phone,summary:'Home savings plan request for Living Trust Mortgage Bank. Could save N'+amount+' each month.'});setOk(true)}
  catch(err){setError(err instanceof Error?err.message:'Please try again.')}finally{setBusy(false)}};
 if(ok)return <Dialog labelId="ls-save-done" title="Thank you." intro="We've passed your details to Living Trust Mortgage Bank. They will contact you to open your savings plan." onClose={onClose}><button type="button" className="ls-sh-btn ls-sh-btn-primary" onClick={onClose}>Done</button></Dialog>;
 return <Dialog labelId="ls-save-title" title="Start a home savings plan" intro="Save toward your 20% with Living Trust Mortgage Bank, in your own name, month by month." onClose={onClose}>
  <form onSubmit={submit}>{error&&<p className="ls-sh-error" role="alert">{error}</p>}
   <Field label="Full name"><TextInput name="name" required maxLength={120} autoComplete="name"/></Field>
   <Field label="Phone"><TextInput name="phone" type="tel" required maxLength={20} autoComplete="tel"/></Field>
   <Field label="Email"><TextInput name="email" type="email" required maxLength={120} autoComplete="email"/></Field>
   <Field label="How much could you save each month?"><TextInput name="amount" prefix="N" inputMode="numeric" required maxLength={14}/></Field>
   <button className="ls-sh-btn ls-sh-btn-orange" disabled={busy}>{busy?'Sending…':'Start my savings plan'}</button>
  </form>
 </Dialog>;
}

/* ---------- Partnerships form ---------- */
export function PartnershipsForm(){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[ok,setOk]=useState(false);
 const submit=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);
  const name=String(f.get('name')||'').trim(),email=String(f.get('email')||'').trim(),phone=String(f.get('phone')||'').trim();
  setBusy(true);setError('');setOk(false);
  try{await sendLead('Other',{name,email,phone,summary:'Realtor network sign-up. Does: '+f.get('role')+'. State: '+f.get('state')+'. '+(String(f.get('more')||'').trim()?'More: '+String(f.get('more')).trim():'')});form.reset();setOk(true)}
  catch(err){setError(err instanceof Error?err.message:'Please try again.')}finally{setBusy(false)}};
 return <form className="ls-sh-form-card" onSubmit={submit}>
  {ok&&<p className="ls-sh-success" role="status">Thank you. Our partnerships team will contact you within 2 working days.</p>}
  {error&&<p className="ls-sh-error" role="alert">{error}</p>}
  <div className="ls-sh-form-grid">
   <div className="full"><Field label="Full name"><TextInput name="name" required maxLength={120} autoComplete="name"/></Field></div>
   <Field label="Phone number"><TextInput name="phone" type="tel" required maxLength={20} autoComplete="tel"/></Field>
   <Field label="Email"><TextInput name="email" type="email" required maxLength={120} autoComplete="email"/></Field>
   <Field label="What do you do?"><select name="role" required defaultValue=""><option value="" disabled>Choose one</option>{['Realtor or agent','Developer','Landowner','Bank or finance','Corporate or cooperative','Other'].map(x=><option key={x}>{x}</option>)}</select></Field>
   <Field label="State"><select name="state" required defaultValue=""><option value="" disabled>Choose a state</option>{nigerianStates.map(x=><option key={x}>{x}</option>)}</select></Field>
   <div className="full"><Field label="Tell us more (optional)"><textarea name="more" maxLength={1500}/></Field></div>
  </div>
  <button className="ls-sh-btn ls-sh-btn-orange" disabled={busy}>{busy?'Sending…':'Join the network'} <ApprovedArrow/></button>
 </form>;
}

/* ---------- Projects by state, with the quiz ---------- */
export function ProjectsByState(){
 const [state,setState]=useState('All states');
 const [kind,setKind]=useState<ProjectKind>('House');
 const inState=state==='All states'?socialProjects:socialProjects.filter(p=>p.state===state);
 const empty=state!=='All states'&&inState.length===0;
 const list=(empty?socialProjects:inState).filter(p=>p.kind===kind);
 const [quizDone,setQuizDone]=useState(false);
 const submitQuiz=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);
  const email=String(f.get('email')||'').trim(),name=String(f.get('name')||'').trim();
  if(email&&name){try{await sendLead('Other',{name,email,phone:String(f.get('phone')||''),summary:'States quiz: wants a '+f.get('kind')+' in '+f.get('qstate')+', could pay '+f.get('pay')+' a month.'})}catch{}}
  setQuizDone(true)};
 return <>
  <div className="ls-sh-filter"><label htmlFor="ls-state">State</label>
   <select id="ls-state" value={state} onChange={e=>setState(e.target.value)}><option>All states</option>{nigerianStates.map(s=><option key={s}>{s}</option>)}</select>
   <div className="ls-sh-tabs" role="tablist" aria-label="Houses or land">{(['House','Land'] as ProjectKind[]).map(k=><button key={k} type="button" role="tab" aria-selected={kind===k} onClick={()=>setKind(k)}>{k==='House'?'Houses':'Land'}</button>)}</div>
  </div>
  {empty&&<p className="ls-sh-nostate">We don&apos;t have homes in {state} yet. Here is what is available now.</p>}
  <div className="ls-sh-cards">{list.map(p=><ProjectCard key={p.slug} p={p}/>)}</div>
  <section className="ls-sh-quiz" style={{marginTop:48}} aria-labelledby="ls-quiz-title">
   <div><p className="ls-sh-kicker">30-SECOND QUIZ · ANONYMOUS</p><h2 id="ls-quiz-title">If not Lagos, where would you want a home?</h2><p>Take our 30-second quiz. Help us decide where to build next. Contact details are optional.</p></div>
   {quizDone?<form aria-live="polite"><p className="ls-sh-success">Thank you. You&apos;ve helped us decide where to build next.</p></form>
   :<form onSubmit={submitQuiz}>
    <Field label="Which state would you want a home in?"><select name="qstate" required defaultValue=""><option value="" disabled>Choose a state</option>{nigerianStates.map(s=><option key={s}>{s}</option>)}</select></Field>
    <Field label="Land or a house?"><select name="kind" required defaultValue=""><option value="" disabled>Choose one</option><option>Land</option><option>A house</option></select></Field>
    <Field label="What could you pay each month?"><select name="pay" required defaultValue=""><option value="" disabled>Choose a range</option>{['Under N100k','N100k to N300k','N300k to N700k','Above N700k'].map(x=><option key={x}>{x}</option>)}</select></Field>
    <p className="ls-sh-note" style={{margin:'0 0 12px'}}>Optional, so we can tell you first when we open there.</p>
    <Field label="Name (optional)"><TextInput name="name" maxLength={120}/></Field>
    <Field label="Phone or WhatsApp (optional)"><TextInput name="phone" type="tel" maxLength={20}/></Field>
    <Field label="Email (optional)"><TextInput name="email" type="email" maxLength={120}/></Field>
    <button className="ls-sh-btn ls-sh-btn-orange" style={{width:'100%'}}>Send my answers</button>
   </form>}
  </section>
 </>;
}

/* ---------- Project page actions (owner spec, 16 Dec 2026) ----------
   Order: Book your plot, Book an inspection, Calculate my loan (houses only), Chat on WhatsApp.
   The first action asks "Let's meet you" once per device. A sold-out project offers the resale list. */
const WHATSAPP='2348188866772';
function InspectionDialog({project,onClose}:{project:SocialProject;onClose:()=>void}){
 const {done}=useMeet();
 const [mode,setMode]=useState<'Physical'|'Virtual'|''>(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const today=new Date();today.setDate(today.getDate()+1);const min=today.toISOString().slice(0,10);
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();const f=new FormData(e.currentTarget);const date=String(f.get('date')||''),time=String(f.get('time')||'');
  if(!mode||!date||!time){setError('Choose Physical or Virtual, a date and a time.');return}
  let meet:Meet|null=null;try{meet=JSON.parse(localStorage.getItem(MEET_KEY)||'null')}catch{}
  setBusy(true);setError('');
  try{await sendLead('Property Inspection',{name:meet?.first||'Website visitor',email:meet?.email||'',phone:meet?.phone,summary:mode+' inspection request for '+project.name+' on '+date+' at '+time+'.'})}
  catch(err){setBusy(false);setError(err instanceof Error?err.message:'Please try again.');return}
  setBusy(false);onClose();
  done('Your inspection is booked.',mode+' inspection of '+project.name+' on '+new Date(date).toLocaleDateString('en-NG',{weekday:'long',day:'numeric',month:'long'})+' at '+time+'. Our customer support team has been told and will confirm with you.');
 };
 return <Dialog labelId="ls-inspect-title" title="Book an inspection" intro={'Choose how you would like to see '+project.name+'.'} onClose={onClose}>
  <form onSubmit={submit}>
   {error&&<p className="ls-sh-error" role="alert">{error}</p>}
   <div className="ls-sh-seg r4-seg" role="radiogroup" aria-label="Inspection type">{(['Physical','Virtual'] as const).map(m=><button type="button" key={m} role="radio" aria-checked={mode===m} className={mode===m?'on':''} onClick={()=>setMode(m)}>{m}</button>)}</div>
   <Field label="Date"><TextInput name="date" type="date" min={min} required/></Field>
   <label className="ls-sh-field"><span>Time</span><select name="time" required defaultValue="" className="r4-select"><option value="" disabled>Choose a time</option>{['9:00 am','10:00 am','11:00 am','12:00 pm','1:00 pm','2:00 pm','3:00 pm','4:00 pm'].map(t=><option key={t}>{t}</option>)}</select></label>
   <button className="ls-sh-btn ls-sh-btn-primary" disabled={busy}>{busy?'Booking…':'Confirm my inspection'}</button>
  </form>
 </Dialog>;
}
function ProjectActionButtons({project}:{project:SocialProject}){
 const {gate,done}=useMeet();
 const [inspect,setInspect]=useState(false);
 const sold=project.status==='Sold out';
 const message=encodeURIComponent("Hello, I'm interested in "+project.name);
 const go=(url:string,newTab=false)=>gate(()=>{if(newTab)window.open(url,'_blank','noopener');else window.location.href=url});
 return <section className="r4-project-actions" aria-label={project.name+' actions'}><div className="ls-sh-wrap">
  {sold&&<div className="r4-resale"><div><strong>Sold out: resale plots only</strong><span>Join the resale list and we will tell you when a plot is offered for resale.</span></div>
   <button type="button" className="ls-sh-btn r4-btn-orange" onClick={()=>gate(m=>{void sendLead('Develop',{name:m.first,email:m.email,phone:m.phone,summary:m.first+' would like to join the resale list for '+project.name+'.'}).catch(()=>{});done('You are on the resale list.','We will contact you when a plot at '+project.name+' is offered for resale.')})}>Join the resale list</button></div>}
  <dl className="r4-facts">
   <div><dt>Location</dt><dd>{project.location}</dd></div><div><dt>Type</dt><dd>{project.kind}{project.detail?', '+project.detail:''}</dd></div>
   <div><dt>Status</dt><dd>{project.status}</dd></div><div><dt>Price</dt><dd>{project.price}</dd></div>
  </dl>
  <div className="r4-action-row">
   {!sold&&<button type="button" className="ls-sh-btn r4-btn-orange" onClick={()=>go(project.bookingUrl||PORTAL_FORMS+(project.kind==='House'?'develop-house':'develop-land'),true)}>Book your plot</button>}
   <button type="button" className="ls-sh-btn r4-btn-orange" onClick={()=>gate(()=>setInspect(true))}>Book an inspection</button>
   {project.kind==='House'&&<button type="button" className="ls-sh-btn r4-btn-orange" onClick={()=>go('/loan-calculator'+(project.priceValue?'?price='+project.priceValue:''))}>Calculate my loan</button>}
   <button type="button" className="ls-sh-btn r4-btn-outline" onClick={()=>go('https://wa.me/'+WHATSAPP+'?text='+message,true)}>Chat on WhatsApp</button>
  </div>
 </div>{inspect&&<InspectionDialog project={project} onClose={()=>setInspect(false)}/>}</section>;
}
export function ProjectActions({slug}:{slug:string}){
 const project=socialProjects.find(p=>p.slug===slug);
 if(!project)return null;
 return <MeetProvider topic="Develop"><ProjectActionButtons project={project}/></MeetProvider>;
}
