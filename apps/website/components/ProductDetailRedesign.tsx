'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import LoanIllustrator from './LoanIllustrator';
import ApprovedArrow from './ApprovedArrow';
import {landshopProductCards} from '../lib/landshop-brand-media';
import './product-detail-redesign.css';
import './product-detail-luxury.css';

type ProductId='develop'|'incubate'|'grow'|'devpro'|'estatepro';
export type PageId=ProductId|'products';
type Action={label:string;href?:string;intent?:string};
type PageConfig={
 name:string;eyebrow:string;title:string;description:string;photo:string;photoAlt:string;photoLabel:string;
 highlights:[string,string][];heading:string;intro:string;features:[string,string][];
 steps:[string,string][];faqs:[string,string][];links:{title:string;description:string;href?:string;intent?:string}[];
 primary:Action;secondary:Action;status?:string;note?:string;
};
const secureApplications:Partial<Record<ProductId,{name:string;slug:string;description:string}[]>>={
 develop:[
  {name:'Develop Land',slug:'develop-land',description:'Secure land acquisition application for a currently eligible offer.'},
  {name:'Develop House',slug:'develop-house',description:'Secure house acquisition application for a documented available property.'},
  {name:'Property Inspection',slug:'develop-inspection',description:'Request a confirmed inspection of an eligible property.'}
 ],
 incubate:[
  {name:'Incubate Investment',slug:'incubate-investment',description:'Access the formal suitability review only where an approved programme is open.'}
 ],
 grow:[
  {name:'Beta Mortgage',slug:'beta-mortgage',description:'Complete the approved off-plan mortgage assessment application.'},
  {name:'Mortgage Xtra',slug:'mortgage-xtra',description:'Apply for an eligible completed-home financing assessment.'},
  {name:'Mortgage Xtra Inspection',slug:'mortgage-xtra-inspection',description:'Request a confirmed mortgage-linked property visit.'}
 ]
};
const pages:Record<PageId,PageConfig>={
 products:{
  name:'Products',eyebrow:'LANDSHOP PRODUCTS',title:'A property solution for every stage of your journey.',
  description:'From buying land or a home to property-linked investment and home financing, discover the Landshop product designed around your next decision.',
  photo:'/owner/2026/estate-architecture.webp',photoAlt:'Original Nigerian townhouse photography from the Landshop property archive',photoLabel:'Original Landshop property photography',
  highlights:[['Three products','Develop, Incubate and Grow'],['Clear choices','Compare each product and its purpose'],['Guided next steps','Find the right enquiry or application']],
  heading:'Explore a solution that fits your goal.',intro:'Each Landshop product serves a different need. Compare your options, understand the terms and move forward confidently.',
  features:[['Develop','Buy land or homes outright or in instalments.'],['Incubate','Invest in property and earn annual payouts.'],['Grow','Finance a home with Beta Mortgage or Mortgage Xtra.']],
  steps:[['Explore','Choose the product that matches your goal'],['Understand','Review current availability and eligibility'],['Consult','Request records and discuss terms'],['Proceed','Use the appropriate secure application']],
  faqs:[['How do I choose a product?','Start with your goal: choose Develop to buy land or a home, Incubate to invest in property, or Grow to finance a home.'],['Can I apply without choosing a property?','Some products accept preliminary enquiries. Formal applications may require a verified property, lender terms or supporting documents.']],
  links:[],primary:{label:'Compare products',href:'#lsp-options'},secondary:{label:'Speak with a consultant',intent:'Product selection consultation'},
  status:'Products and availability depend on the current written terms.',note:'Always request current product terms, eligibility and verified documents before committing funds.'
 },
 develop:{
  name:'Develop',eyebrow:'LANDSHOP DEVELOP',title:'Buy land or a home, outright or in instalments.',
  description:'Develop is Landshop’s property acquisition product. Choose a plot or a home in a Landshop estate and pay outright, or spread your payments over up to 10 years.',
  photo:'/owner/2026/product-develop.webp',photoAlt:'Aerial photograph of a Landshop land development beside a waterway',photoLabel:'',
  highlights:[['Land and homes','Plots from 300 sqm, plus houses'],['Up to 10 years','Pay outright or in instalments'],['Full documents','Receipt, Contract of Sale, Deed of Assignment and Survey']],
  heading:'How Develop works.',intro:'Pick your estate and property, choose how you want to pay, and receive your title documents when payment is complete.',
  features:[['Outright payment','Pay within 0 to 3 months with no additional interest.'],['Instalment plan','Spread payments over up to 10 years at a premium.'],['Prime and Luxury','Prime properties usually retail from about ₦1.5 million to ₦40 million; Luxury properties from ₦40 million upwards.']],
  steps:[['Choose','Pick an estate and a plot or home'],['Inspect','Book a physical or virtual site visit'],['Apply','Complete the Land or House application'],['Pay and own','Receive your receipt, then your title documents on full payment']],
  faqs:[['Can I buy outright or through instalments?','Yes. Payments completed within 0 to 3 months count as outright and attract no additional interest. Instalment plans run for up to 10 years. Ask us about current releases.'],['What documents do I receive?','An electronic receipt after your initial deposit. After full payment: your land receipt, Contract of Sale, Deed of Assignment and Survey document.'],['When can I build?','Once all statutory payments are complete and you have submitted the signed estate guidelines. Building must start within 12 months of allocation.']],
  links:[{title:'Prime collection',description:'Land and homes from about ₦1.5 million to ₦40 million.',href:'/collections/prime'},{title:'Luxury collection',description:'Exclusive land and homes from ₦40 million upwards.',href:'/collections/luxury'}],
  primary:{label:'Explore properties',href:'/properties'},secondary:{label:'Speak with a consultant',intent:'Develop acquisition enquiry'},
 },
 incubate:{
  name:'Incubate',eyebrow:'LANDSHOP INCUBATE',title:'Invest in property without buying it outright.',
  description:'Incubate lets you earn returns by investing in square metres of land or slots in houses, rather than buying a whole property.',
  photo:'/owner/2026/product-incubate.webp',photoAlt:'Estate entrance and completed homes from the Landshop photo archive',photoLabel:'',
  highlights:[['Land or houses','Invest in sqm of land or house slots'],['From one bundle','30 sqm of land or 1 house slot'],['Annual payouts','Terms of up to five years']],
  heading:'How Incubate works.',intro:'Choose a land or house investment, decide how many bundles you want and pick your investment plan. Your payouts follow the terms of your investment agreement.',
  features:[['Square metres of land','A full plot is 600 sqm. The minimum land bundle is 30 sqm.'],['Slots in houses','A slot is 1/20 of a full housing unit. The minimum is one slot.'],['Payouts','Paid annually, starting 12 months after your investment is confirmed, into your verified personal bank account.']],
  steps:[['Choose','Pick land or houses and your number of bundles'],['Apply','Complete the Incubate Investment form'],['Confirm','Receive your personalised confirmation'],['Earn','Receive annual payouts under your agreement']],
  faqs:[['Is there a maximum investment?','No. The minimum is one bundle: 30 sqm of land or 1 house slot.'],['Does investing give me ownership of the property?','No. Incubate is an investment. Your rights are set out in your investment agreement.']],
  links:[{title:'Speak with a consultant',description:'Ask about current Incubate opportunities and investment plans.',intent:'Incubate investment enquiry'}],
  primary:{label:'Start your investment',href:'https://portal.landshopnigeria.com/applications/incubate-investment'},secondary:{label:'Speak with a consultant',intent:'Incubate investment enquiry'},
 },
 grow:{
  name:'Grow',eyebrow:'LANDSHOP GROW',title:'Finance your home with a mortgage.',
  description:'Grow helps you own a home through two mortgage options: Beta Mortgage for off-plan homes and Mortgage Xtra for completed Xtra homes. Landshop acts as your mortgage broker.',
  photo:'/owner/2026/product-grow.webp',photoAlt:'Homeowner outside a completed residence in a Nigerian development',photoLabel:'',
  highlights:[['Beta Mortgage','Off-plan homes: 30% equity, 70% mortgage'],['Mortgage Xtra','Completed homes: 30% equity, mortgage as rent'],['Broker support','NHF registration and lender processing']],
  heading:'How Grow works.',intro:'Choose the mortgage that fits your home, complete the pre-qualification form, and Landshop forwards your details to a Primary Mortgage Bank for processing.',
  features:[['Beta Mortgage','For off-plan homes. You pay 30% equity, outright, in 2 to 6 monthly instalments or from pension funds, and a mortgage covers 70%.'],['Mortgage Xtra','For completed Xtra homes at Harris Drive and Luxiar Apartments. You pay 30% equity and the mortgage is paid as rent at 7% of the property value.'],['NHF and lender','We help with your NHF registration and open a mortgage bank account with the lender.']],
  steps:[['Choose','Beta Mortgage or Mortgage Xtra'],['Estimate','Try the mortgage calculator'],['Apply','Complete the pre-qualification form'],['Lender review','The mortgage bank assesses and confirms your terms']],
  faqs:[['Does pre-qualification mean I am approved?','No. The mortgage bank reviews your application and confirms the final terms.'],['Do I need an NHF number to apply?','No. You can apply without one, and Landshop will help with your NHF registration.']],
  links:[{title:'Beta Mortgage',description:'Off-plan homes with 30% equity and a 70% mortgage.',href:'/grow/beta-mortgage'},{title:'Mortgage Xtra',description:'Completed Xtra homes with 30% equity and mortgage as rent.',href:'/grow/mortgage-xtra'},{title:'Mortgage calculator',description:'Estimate your monthly payments.',href:'/mortgage-calculator'}],
  primary:{label:'Explore mortgage options',href:'#lsp-options'},secondary:{label:'Speak with a consultant',intent:'Grow mortgage advisory consultation'},
 },
 devpro:{
  name:'DevPro',eyebrow:'ESTATE INFRASTRUCTURE CREDIT',title:'Plan essential infrastructure with confidence.',
  description:'Explore enquiries about eligible financing for estate development obligations, including drainage, internal roads, security fencing and shared facilities.',
  photo:'/owner/2026/garden-building-workers.webp',photoAlt:'Archival Landshop construction activity on a Nigerian estate',photoLabel:'Documented Landshop estate construction',
  highlights:[['Existing subscribers','For qualifying Landshop estate customers'],['Infrastructure focus','Defined eligible development obligations'],['Subject to approval','All lending terms require confirmation']],
  heading:'Make estate development easier to plan.',intro:'Understand the infrastructure requirement, potential financing scope and supporting documents before asking for a formal assessment.',
  features:[['Know what may qualify','Eligible infrastructure categories depend on the approved programme.'],['Review repayment assumptions','Use the illustrative calculator and obtain the actual fees and rates from a lender.'],['Request guidance','Provide estate records to help determine the next appropriate step.']],
  steps:[['Confirm','Identify the development obligation'],['Prepare','Gather estate and subscriber information'],['Estimate','Review illustrative repayments and fees'],['Enquire','Request a formal eligibility discussion']],
  faqs:[['Does DevPro cover every levy?','No. Coverage depends on the estate, funding programme and written lender criteria.'],['Is finance automatically approved?','No. A lender must assess the subscriber and issue an approved offer.']],
  links:[{title:'Eligibility consultation',description:'Tell us about your estate and the infrastructure levy.',intent:'DevPro infrastructure financing eligibility'},{title:'Our estates',description:'Review Landshop estate information and property history.',href:'/estates'}],
  primary:{label:'Ask about eligibility',intent:'DevPro infrastructure financing eligibility'},secondary:{label:'Explore our estates',href:'/estates'},
  status:'Enquiries subject to documentation and lender review.',
  note:'Any sample payment calculation is illustrative, not an approved financial offer. Rates, fees and repayment schedules require a lender written confirmation.'
 },
 estatepro:{
  name:'EstatePro',eyebrow:'CONSTRUCTION FINANCE · ESTATEPRO',title:'Turn your building plan into a structured next step.',
  description:'Explore construction finance enquiries for eligible Landshop estate subscribers, from property documentation and building budgets to lender assessment.',
  photo:'/owner/2026/estate-architecture.webp',photoAlt:'Completed Nigerian townhouses from the owner-provided Landshop archive',photoLabel:'Original residential estate photography',
  highlights:[['Plot documentation','Prepare ownership and planning records'],['Construction budget','Review realistic building costs'],['Lender assessment','Finance is subject to approval']],
  heading:'Build from a plan supported by clear numbers.',intro:'A defined construction budget and appropriate property documents help you understand your financing needs before approaching a lender.',
  features:[['Prepare a building plan','Confirm designs, permits, materials, site readiness and expected project stages.'],['Review affordability','Calculate the amount you may need and assess sample repayment scenarios.'],['Request lender consideration','Provide relevant records for an eligibility enquiry, not an automatic approval.']],
  steps:[['Document','Confirm land ownership and planning requirements'],['Budget','Estimate costs and contingency'],['Assess','Review funding requirements and eligibility'],['Submit','Request a formal finance assessment']],
  faqs:[['Is construction funding guaranteed?','No. A lender must review the property, documentation and applicant before offering any facility.'],['Do I need an approved building plan?','Building documentation and approvals may be required depending on the financing programme and property.']],
  links:[{title:'Construction finance enquiry',description:'Explain your building stage, budget and financing requirements.',intent:'EstatePro construction finance eligibility'},{title:'Property advisory',description:'Ask about documentation and planning requirements.',intent:'EstatePro property documentation advice'}],
  primary:{label:'Enquire about construction finance',intent:'EstatePro construction finance eligibility'},secondary:{label:'Speak with an advisor',intent:'EstatePro advisory consultation'},
  status:'Construction finance enquiries are subject to lender assessment.',
  note:'Illustrative repayments are not lending commitments. Actual loan availability, rates, security, fees and tenure must be confirmed in writing.'
 }
};

export default function ProductDetailRedesign({page}:{page:PageId}){
 const d=pages[page];
 const eligibleApplications=page==='products'?[]:(secureApplications[page]||[]);
 const [modal,setModal]=useState<string|null>(null);
 const [detailTab,setDetailTab]=useState<'overview'|'process'|'options'>('overview');
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState<{ok:boolean;message:string;reference?:string}|null>(null);
 const dialogRef=useRef<HTMLDivElement>(null);
 const openModal=(intent:string)=>{setModal(intent);setFeedback(null);setBusy(false)};
 useEffect(()=>{
  if(!modal)return;
  const prior=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const priorOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  const first=dialogRef.current?.querySelector<HTMLInputElement>('input[name="full_name"]');
  first?.focus();
  const handler=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){setModal(null);return}
   if(e.key!=='Tab')return;
   const focusable=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('input:not([type="hidden"]),select,textarea,button,a[href]')||[]).filter(x=>!x.hasAttribute('disabled'));
   if(!focusable.length)return;
   const firstFocusable=focusable[0],lastFocusable=focusable[focusable.length-1];
   if(e.shiftKey&&document.activeElement===firstFocusable){e.preventDefault();lastFocusable.focus()}
   else if(!e.shiftKey&&document.activeElement===lastFocusable){e.preventDefault();firstFocusable.focus()}
  };
  window.addEventListener('keydown',handler);
  return()=>{document.body.style.overflow=priorOverflow;window.removeEventListener('keydown',handler);prior?.focus()}
 },[modal]);
 async function submitEnquiry(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setBusy(true);setFeedback(null);
  const fields=new FormData(e.currentTarget);
  const interest=modal||'General product enquiry';
  const message='Product: '+d.name+'. Request: '+interest+'.\n'+String(fields.get('message')||'').trim();
  const topic=d.name==='Develop'||d.name==='Incubate'||d.name==='Grow'?d.name:'Other';
  try{
   const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    full_name:String(fields.get('full_name')||'').trim(),email:String(fields.get('email')||'').trim(),
    phone:String(fields.get('phone')||'').trim(),topic,message,consent:fields.get('consent')==='on',website:String(fields.get('website')||'')
   })});
   const result=await response.json() as {ok?:boolean;message?:string;reference?:string};
   setFeedback({ok:response.ok&&result.ok===true,message:result.message||'The request could not be submitted.',reference:result.reference});
  }catch{setFeedback({ok:false,message:'Unable to submit right now. Please email care@landshopnigeria.com.'})}
  finally{setBusy(false)}
 }
 function ActionButton({action,solid=false}:{action:Action;solid?:boolean}){
  const cls=solid?'lsp-primary':'lsp-outline';
  return action.href?<Link className={cls} href={action.href}>{action.label}<ApprovedArrow /></Link>
   :<button type="button" className={cls} onClick={()=>openModal(action.intent||action.label)}>{action.label}<ApprovedArrow /></button>;
 }
 const productCard=(slug:ProductId)=>{
  const product=landshopProductCards.find(x=>x.slug===slug);
  if(!product)return null;
  return <Link key={slug} href={'/plans/'+slug} className="lsp-product-card">
   <div className="lsp-product-card-media">{product.photo?<img src={product.photo} alt={product.photoAlt} loading="lazy"/>:<img src={pages[slug].photo} alt={pages[slug].photoAlt} loading="lazy"/>}</div>
   <div className="lsp-product-card-body"><span className="lsp-kicker">{pages[slug].eyebrow}</span><img className="lsp-product-logo" src={product.logo} alt={product.name+' logo'} loading="lazy"/><p>{product.description}</p><strong>Explore {product.name} <ApprovedArrow /></strong></div>
  </Link>
 };

 const luxuryTitles:Record<PageId,[string,string]>={
  products:['Develop, Incubate','and Grow.'],
  develop:['Buy land or a home,','outright or in instalments.'],
  incubate:['Invest in property','without buying it outright.'],
  grow:['Finance your home','with a mortgage.'],
  devpro:['Develop with','a clearer plan.'],
  estatepro:['Build with','confidence.']
 };
 const heroButtonLabels:Record<PageId,string>={
  products:'Explore Products',
  develop:'Explore Properties',
  incubate:'Start Your Investment',
  grow:'Explore Mortgage',
  devpro:'Check Eligibility',
  estatepro:'Enquire Now'
 };
 const [luxuryTitle,luxuryAccent]=luxuryTitles[page];
 const goToTab=(tab:'overview'|'process'|'options')=>{
  setDetailTab(tab);
  const panel=document.getElementById('lsp-options');
  if(panel){
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   panel.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  }
 };
 return <main className="lsp-product lsp-luxury">
  <div className="lsp-shell">
   <nav className="lsp-crumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span>{page!=='products'&&<><Link href="/products">Products</Link><span>/</span></>}{d.name}</nav>
   <section className="lsp-hero" aria-labelledby="lsp-title">
    <div className="lsp-hero-copy">
     <span className="lsp-kicker">{d.eyebrow}</span>
     <h1 id="lsp-title">{luxuryTitle} <em>{luxuryAccent}</em></h1>
     <p>{d.description}</p>
     <div className="lsp-actions">
      {page==='grow'?<button type="button" className="lsp-primary" onClick={()=>goToTab('options')}><span>{heroButtonLabels[page]}</span><ApprovedArrow /></button>
       :<ActionButton action={{...d.primary,label:heroButtonLabels[page]}} solid/>}
      <button type="button" className="lsp-outline" onClick={()=>goToTab('process')}><span>How it works</span><ApprovedArrow /></button>
     </div>
     {d.status&&<p className="lsp-status">{d.status}</p>}
    </div>
    <figure className="lsp-hero-photo">
     <img src={d.photo} alt={d.photoAlt} decoding="async" fetchPriority="high"/>
     {d.photoLabel&&<figcaption>{d.photoLabel}</figcaption>}
    </figure>
   </section>
   <div className="lsp-stats" aria-label={d.name+' key considerations'}>{d.highlights.map(([title,desc])=><div className="lsp-stat" key={title}><span className="lsp-stat-mark" aria-hidden="true"/><div><strong>{title}</strong><span>{desc}</span></div></div>)}</div>

   <section className="lsp-compact-panel" id="lsp-options" aria-labelledby="lsp-panel-heading">
    <div className="lsp-compact-heading">
     <div><span className="lsp-kicker">{d.name.toUpperCase()}</span><h2 id="lsp-panel-heading">{page==='products'?<>Choose your <em>product.</em></>:<>How {d.name} <em>works.</em></>}</h2></div>
     <div className="lsp-compact-tabs" role="tablist" aria-label={d.name+' product details'}>
      <button type="button" id="lsp-tab-overview" role="tab" aria-selected={detailTab==='overview'} aria-controls="lsp-detail-panel" tabIndex={detailTab==='overview'?0:-1} onClick={()=>setDetailTab('overview')}>Overview</button>
      <button type="button" id="lsp-tab-process" role="tab" aria-selected={detailTab==='process'} aria-controls="lsp-detail-panel" tabIndex={detailTab==='process'?0:-1} onClick={()=>setDetailTab('process')}>How It Works</button>
      {page!=='products'&&<button type="button" id="lsp-tab-options" role="tab" aria-selected={detailTab==='options'} aria-controls="lsp-detail-panel" tabIndex={detailTab==='options'?0:-1} onClick={()=>setDetailTab('options')}>Next Steps</button>}
     </div>
    </div>
    <div className="lsp-compact-content" role="tabpanel" id="lsp-detail-panel" aria-labelledby={'lsp-tab-'+detailTab}>
     <div className="lsp-tab-panel" hidden={detailTab!=='overview'}>{page==='products'?
      <div className="lsp-products-grid">{(['develop','incubate','grow'] as ProductId[]).map(productCard)}</div>:
      <div className="lsp-luxury-overview">
       <div className="lsp-luxury-statement"><span className="lsp-kicker">THE LANDSHOP APPROACH</span>
        <h3>{page==='incubate'?<>Earn from property <em>without buying it.</em></>:page==='develop'?<>Own land or a home <em>on your terms.</em></>:page==='grow'?<>Own your home <em>with a mortgage.</em></>:page==='devpro'?<>Infrastructure with <em>a structured plan.</em></>:<>Build from <em>a stronger foundation.</em></>}</h3>
        <p>{d.intro}</p>
       </div>
       <div className="lsp-compact-features">{d.features.map(([title,description])=><article key={title} className="lsp-compact-feature"><span className="lsp-benefit-line" aria-hidden="true"/><div><h3>{title}</h3><p>{description}</p></div></article>)}</div>
      </div>}</div>
     <div className="lsp-tab-panel" hidden={detailTab!=='process'}><div className="lsp-compact-process">{d.steps.map(([title,description])=><article key={title}><span className="lsp-process-dot" aria-hidden="true"/><div><h3>{title}</h3><p>{description}</p></div></article>)}</div></div>
     {page!=='products'&&<div className="lsp-tab-panel" hidden={detailTab!=='options'}><div className="lsp-compact-options">
      <div className="lsp-compact-pathways">{d.links.map(item=><article key={item.title}><div><h3>{item.title}</h3><p>{item.description}</p></div>{item.href?<Link href={item.href}>Explore <ApprovedArrow/></Link>:<button type="button" onClick={()=>openModal(item.intent||item.title)}>Enquire <ApprovedArrow/></button>}</article>)}</div>
      {eligibleApplications.length>0&&<div className="lsp-compact-secure"><div><span className="lsp-kicker">SECURE APPLICATIONS</span><h3>Ready for a formal review?</h3><p>Formal applications require current eligibility, documentation and approval.</p></div><div>{eligibleApplications.map(item=><a key={item.slug} href={'https://portal.landshopnigeria.com/applications/'+item.slug} rel="noopener noreferrer"><strong>{item.name}</strong><ApprovedArrow/></a>)}</div></div>}
     </div></div>}
    </div>
   </section>
   {(page==='devpro'||page==='estatepro')&&<section className="lsp-section lsp-calculator"><div className="lsp-heading"><span className="lsp-kicker">FINANCE PLANNER</span><h2>Explore a possible repayment scenario.</h2><p>Adjust your own amount, rate and term assumptions. This is not an offer or approval.</p></div><LoanIllustrator kind={page}/></section>}
   <div className="lsp-luxury-bottom">
    <section className="lsp-section lsp-faq"><div className="lsp-heading"><h2>Good questions. Clear answers.</h2></div><div className="lsp-faq-list">{d.faqs.map(([question,answer])=><details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div></section>
    <section className="lsp-conversion"><div><span className="lsp-kicker">PERSONAL PROPERTY GUIDANCE</span><h2>Your next move deserves a clear plan.</h2><p>Our team is here to help you understand the options before making a decision.</p></div><button type="button" className="lsp-primary" onClick={()=>openModal(d.name+' next-step consultation')}>Speak with Landshop <ApprovedArrow /></button></section>
   </div>
   {d.note&&<p className="lsp-disclosure">{d.note}</p>}
  </div>
  {modal&&<div className="lsp-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}>
   <div ref={dialogRef} className="lsp-modal" role="dialog" aria-modal="true" aria-labelledby="lsp-modal-title" aria-describedby="lsp-modal-desc">
    <button type="button" className="lsp-modal-close" onClick={()=>setModal(null)} aria-label="Close enquiry form">×</button>
    <span className="lsp-kicker">{d.name.toUpperCase()} ENQUIRY</span><h2 id="lsp-modal-title">{modal}</h2><p id="lsp-modal-desc">Share your contact details and question. The Landshop team will review your enquiry and respond through its official support process.</p>
    {feedback?.ok?<div className="lsp-modal-success" role="status"><strong>Enquiry received.</strong><p>{feedback.message}</p>{feedback.reference&&<p>Reference: <strong>{feedback.reference}</strong></p>}<button className="lsp-primary" type="button" onClick={()=>setModal(null)}>Close</button></div>:
     <form onSubmit={submitEnquiry}><div className="lsp-form-grid"><label>Full name <span>*</span><input name="full_name" autoComplete="name" minLength={2} maxLength={120} placeholder="Your full name" required/></label><label>Email address <span>*</span><input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required/></label><label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={30} placeholder="+234 ..."/></label><label>Product<input value={d.name} readOnly aria-label="Selected Landshop product"/></label><label className="lsp-wide">How can we help? <span>*</span><textarea name="message" minLength={20} maxLength={2800} required rows={4} placeholder="Tell us what you want to achieve, your preferred location or your question."/></label></div>
      <label className="lsp-consent"><input type="checkbox" name="consent" required/><span>I agree to be contacted about this enquiry and acknowledge the <Link href="/privacy" target="_blank" rel="noopener noreferrer">privacy notice</Link>.</span></label>
      <div className="lsp-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
      {feedback&&!feedback.ok&&<p className="lsp-form-error" role="alert">{feedback.message}</p>}
      <button className="lsp-primary lsp-submit" type="submit" disabled={busy}>{busy?'Submitting enquiry...':'Submit enquiry'} <ApprovedArrow /></button><p className="lsp-modal-note">Submitting an enquiry does not reserve a property, approve financing or create an ownership interest.</p>
     </form>}
   </div></div>}
 </main>;
}
