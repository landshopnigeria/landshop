'use client';
import {sessionUser} from '../../../../../packages/shared/session-user';
import BrandedSelect from '../../../components/BrandedSelect';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {browserSupabase} from '../../../lib/supabase-browser';
import {formDefinitions, type Field} from '../../../lib/landshop-forms';
import {assertLandshopPasswordSafe} from '../../../../../packages/shared/landshop-password-screen';
import {checkName,checkEmail,checkPhone,firstBlockMessage} from '../../../../../packages/shared/identity-check';
type Value=Record<string,string>;
// Owner wording: the page title names the application and the product, e.g. "Land subscription application for Develop".
const formHeadings:Record<string,string>={
 'develop-land':'Land subscription application for Develop',
 'develop-house':'House subscription application for Develop',
 'beta-mortgage':'Mortgage pre-qualification application for Beta Mortgage',
 'mortgage-xtra':'Mortgage pre-qualification application for Mortgage Xtra',
 'develop-inspection':'Inspection booking for Develop',
 'mortgage-xtra-inspection':'Inspection booking for Mortgage Xtra',
 'incubate-investment':'Investment subscription application for Incubate'
};
/**
 * Owner round 5 (16 Dec 2026): on every screen size, first, middle and last name share one row (a third each),
 * username and email share one row (70/30), other short fields sit two to a row, and long fields take the full width.
 */
const NAME_KEYS=new Set(['first_name','middle_name','last_name']);
const isLong=(f:Field)=>f.type==='textarea'||f.type==='checkbox'||/address|declaration|notes|context|request/.test(f.key)||f.label.length>44;
export function fieldRows(fields:Field[]):{kind:'thirds'|'pair'|'full';fields:Field[]}[]{
 const rows:{kind:'thirds'|'pair'|'full';fields:Field[]}[]=[];let pending:Field|null=null;
 const flush=()=>{if(pending){rows.push({kind:'pair',fields:[pending]});pending=null}};
 for(let i=0;i<fields.length;i++){
  const f=fields[i];
  if(NAME_KEYS.has(f.key)){
   const names=[f];while(i+1<fields.length&&NAME_KEYS.has(fields[i+1].key))names.push(fields[++i]);
   flush();rows.push({kind:'thirds',fields:names});continue;
  }
  if(isLong(f)){flush();rows.push({kind:'full',fields:[f]});continue}
  if(pending){rows.push({kind:'pair',fields:[pending,f]});pending=null}else pending=f;
 }
 flush();return rows;
}
export default function ApplicationForm({slug}:{slug:string}){
 const definition=formDefinitions[slug];
 const [step,setStep]=useState(0),[answers,setAnswers]=useState<Value>({}),[draftId,setDraftId]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[files,setFiles]=useState<Record<string,File>>({});
 const [loading,setLoading]=useState(true),[submitted,setSubmitted]=useState(false),[savedDocuments,setSavedDocuments]=useState<string[]>([]),[autosaveStatus,setAutosaveStatus]=useState('');
 const [authenticated,setAuthenticated]=useState<boolean|null>(null);
 const lastSaved=useRef(''),autoSaving=useRef(false),submissionInFlight=useRef(false);
 // Account step: every decision form creates the customer's Landshop login (username, email, password).
 // The password is sent only to Supabase Auth and is never stored in the application answers.
 const [account,setAccount]=useState({username:'',email:'',password:'',confirm:''}),[verifyEmail,setVerifyEmail]=useState('');
 // Restore only the authenticated user's own matching unsubmitted subscription, never another form.
 useEffect(()=>{
  let active=true;
  (async()=>{
   if(!definition){setLoading(false);return}
   try{
    const db=browserSupabase();
    const {data:{user}}=await sessionUser(db);
    if(!user){if(active)setAuthenticated(false);return}
    if(active){setAuthenticated(true);if(user.email)setAnswers(previous=>previous.email?previous:{...previous,email:user.email!})}
    const {data,error}=await db.from('applications').select('id,answers').eq('applicant_id',user.id).eq('kind',definition.kind)
      .eq('status','draft').order('created_at',{ascending:false}).limit(20);
    if(error)throw error;
    const existing=data?.find(record=>record.answers?.form_slug===slug ||
     (!record.answers?.form_slug && definition.kind!=='inspection'));
    if(existing&&active){
     const restored=existing.answers as Value;
     setDraftId(existing.id);setAnswers(restored);lastSaved.current=JSON.stringify(restored);
     const docs=await db.from('application_documents').select('document_type').eq('application_id',existing.id);
     if(active)setSavedDocuments((docs.data||[]).map(row=>row.document_type));
     setAutosaveStatus('Your saved application has been restored.');
    }
   }catch{if(active)setAutosaveStatus('Saved drafts could not be retrieved. Please sign in or check your connection.')}
   finally{if(active)setLoading(false)}
  })();
  return()=>{active=false};
 },[slug]);
 // Autosave answer edits after the first Save & Next. Files remain private and upload on Save & Next.
 useEffect(()=>{
  if(loading||!draftId||busy||submitted||autoSaving.current||!Object.keys(answers).length)return;
  const snapshot=JSON.stringify(answers);
  if(snapshot===lastSaved.current)return;
  setAutosaveStatus('Unsaved changes');
  const timer=setTimeout(async()=>{
   if(autoSaving.current)return;
   autoSaving.current=true;
   try{
    const db=browserSupabase();
    const {data:{user}}=await sessionUser(db);
    if(!user)throw Error('Authentication required');
    const {data:saved,error}=await db.from('applications').update({answers:{...answers,form_slug:slug}})
      .eq('id',draftId).eq('applicant_id',user.id).eq('status','draft').select('id').maybeSingle();
    if(error||!saved)throw error||Error('Application is no longer editable');
    lastSaved.current=JSON.stringify({...answers,form_slug:slug});
    setAutosaveStatus('Changes saved securely');
   }catch{setAutosaveStatus('Autosave failed. Select Save & Next to retry.')}
   finally{autoSaving.current=false}
  },1200);
  return()=>clearTimeout(timer);
 },[answers,draftId,loading,busy,slug,submitted]);
 async function createAccount(){
  if(busy)return;setBusy(true);setMessage('');
  try{
   const username=account.username.trim().toLowerCase(),email=account.email.trim().toLowerCase();
   if(!/^[a-zA-Z][a-zA-Z0-9_.]{2,29}$/.test(username))throw Error('Username must be 3 to 30 characters and start with a letter.');
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
   const emailIssue=firstBlockMessage(checkEmail(email));if(emailIssue)throw Error(emailIssue);
   if(account.password.length<12||account.confirm!==account.password)throw Error('Use at least 12 password characters and confirm them correctly.');
   await assertLandshopPasswordSafe(account.password);
   const db=browserSupabase();
   const {data,error}=await db.auth.signUp({email,password:account.password,options:{
    emailRedirectTo:'https://portal.landshopnigeria.com/auth/callback?next='+encodeURIComponent('/applications/'+slug),
    data:{username,signup_source:'application:'+slug}}});
   if(error)throw error;
   setAccount({username,email,password:'',confirm:''});
   if(data.session){setAuthenticated(true);setAnswers(previous=>({...previous,email}));setMessage('Your Landshop account is ready. Continue with your application.');}
   else setVerifyEmail(email);
  }catch(e){setMessage(e instanceof Error?e.message:'Unable to create your account.')}
  finally{setBusy(false)}
 }
 if(!definition)return <main style={{padding:40}}>Unknown Landshop application. <Link href="/">Back to portal</Link></main>;
 const fields=definition.steps[step].fields;const set=(key:string,val:string)=>setAnswers(previous=>({...previous,[key]:val}));
 async function ensureDraft(){
  const db=browserSupabase();
  const {data:{user},error:authError}=await sessionUser(db);
  if(authError||!user)throw Error('Sign in to your secure Landshop account before saving.');
  if(draftId)return {db,user,id:draftId};
  const {data,error}=await db.from('applications').insert({applicant_id:user.id,kind:definition.kind,status:'draft',answers:{...answers,form_slug:slug}}).select('id').single();
  if(error||!data)throw Error('Unable to create secure application draft. Check database permissions.');
  setDraftId(data.id);
  return {db,user,id:data.id as string};
 }
 async function save(){
  if(submitted){setMessage('This application has already been submitted.');return null;}
  setBusy(true);setMessage('');
  try{
   const {db,user,id}=await ensureDraft();
   const {data:saved,error}=await db.from('applications').update({answers:{...answers,form_slug:slug}}).eq('id',id).eq('applicant_id',user.id).eq('status','draft').select('id').maybeSingle();
   if(error||!saved)throw Error('Could not save application draft. This application may already be submitted.');
   lastSaved.current=JSON.stringify({...answers,form_slug:slug});
   for(const [kind,file] of Object.entries(files)){
    if(file.size>10485760||file.size<=0)throw Error(kind+' must be under 10 MiB');
    if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type))throw Error('Unsupported document format');
    const extension=file.type==='application/pdf'?'pdf':file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
    const path=user.id+'/'+id+'/'+kind+'-'+crypto.randomUUID()+'.'+extension;
    const {error:uploadError}=await db.storage.from('landshop-applications').upload(path,file,{upsert:false,contentType:file.type});
    if(uploadError)throw Error('Document upload failed. Your draft was saved; try again.');
    const {error:recordError}=await db.from('application_documents').insert({application_id:id,applicant_id:user.id,document_type:kind,object_path:path});
    if(recordError)throw Error('Document registry update failed. Please contact support.');
    setSavedDocuments(previous=>Array.from(new Set([...previous,kind])));
   }
   setFiles({});setAutosaveStatus('Changes saved securely');setMessage('Draft saved privately. Application reference: '+id);
   return id;
  }catch(e){setMessage(e instanceof Error?e.message:'Unable to save draft');return null}
  finally{if(!submissionInFlight.current)setBusy(false)}
 }
 async function saveAndNext(){
  if(!validateFields())return;
  const id=await save();
  if(!id)return;
  setMessage('Saved. Continue with '+definition.steps[step+1].name+'.');
  setStep(x=>x+1);window.scrollTo({top:0,behavior:'smooth'});
 }
 function validateFields(stageFields:Field[]=fields){
  const positiveNumbers=new Set(['quantity','investment_amount','investment_quantity','investment_duration','annual_income','mortgage_amount']);
  const wholeNumbers=new Set(['quantity','investment_quantity','dependents','years_until_retirement']);
  const today=new Date().toISOString().slice(0,10);
  for(const f of stageFields){
   const value=(answers[f.key]||'').trim();
   const exists=f.type==='file'?Boolean(files[f.key]||savedDocuments.includes(f.key)):Boolean(value&&value!=='false');
   if(f.required&&!exists){setMessage('Complete '+f.label+' before continuing.');return false}
   if(!exists)continue;
   if(f.type==='file'){
    const selected=files[f.key];
    if(selected&&(!['image/jpeg','image/png','image/webp','application/pdf'].includes(selected.type)||selected.size<=0||selected.size>10485760)){
     setMessage(f.label+' must be a JPG, PNG, WEBP or PDF under 10 MiB.');return false;
    }
   }
   if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){
    setMessage('Enter a valid email address for '+f.label+'.');return false;
   }
   // Owner request 17 Dec 2026: refuse fake names, emails and phone numbers.
   if(f.type==='email'){const issue=firstBlockMessage(checkEmail(value));if(issue){setMessage(f.label+': '+issue);return false}}
   if(f.type==='tel'){
    const digits=value.replace(/\D/g,'');
    if(digits.length<7||digits.length>15){setMessage('Enter a valid phone number for '+f.label+'.');return false}
    const issue=firstBlockMessage(checkPhone(value));if(issue){setMessage(f.label+': '+issue);return false}
   }
   if(f.key==='kin_name'||f.key==='full_name'){const issue=firstBlockMessage(checkName(value));if(issue){setMessage(f.label+': '+issue);return false}}
   if(f.key==='last_name'&&answers.first_name){const issue=firstBlockMessage(checkName((answers.first_name||'')+' '+value));if(issue){setMessage('Name: '+issue);return false}}
   if(f.type==='number'){
    const number=Number(value);
    if(!Number.isFinite(number)||number<0||(positiveNumbers.has(f.key)&&number<=0)||
       (wholeNumbers.has(f.key)&&!Number.isInteger(number))){
     setMessage('Enter a valid '+(positiveNumbers.has(f.key)?'positive ':'')+'number for '+f.label+'.');return false;
    }
   }
   if(f.type==='date'){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))){
     setMessage('Select a valid date for '+f.label+'.');return false;
    }
    if(f.key==='date_of_birth'&&value>=today){
     setMessage('Date of Birth must be in the past.');return false;
    }
    if(f.key==='inspection_date'&&value<today){
     setMessage('Preferred Inspection Date cannot be in the past.');return false;
    }
   }
  }
  setMessage('');return true;
 }
 async function submit(){
  if(submitted||submissionInFlight.current)return;
  submissionInFlight.current=true;
  setBusy(true);setMessage('');
  try{
   if(!answers.declaration_accepted||!answers.applicant_signature)throw Error('Complete and accept the declaration first.');
   for(let i=0;i<definition.steps.length;i++){
    if(!validateFields(definition.steps[i].fields)){setStep(i);throw Error('Complete all required fields in '+definition.steps[i].name+'.');}
   }
   const id=await save();if(!id)return;
   const {data,error}=await browserSupabase().rpc('landshop_submit_application',{p_id:id});
   if(error||!data)throw Error('Submission requires complete personal, product and declaration details.');
   setSubmitted(true);setAutosaveStatus('Submission recorded securely');
   setMessage('Application submitted successfully. Reference: '+id+'. Follow progress through My Applications.');
  }catch(e){setMessage(e instanceof Error?e.message:'Submission failed')}
  finally{submissionInFlight.current=false;setBusy(false)}
 }
 function input(field:Field){
  const val=answers[field.key]||'';
  const label=field.type==='checkbox'?null:<label htmlFor={field.key}>{field.label}{field.required?' *':''}</label>;
  const common={id:field.key,'aria-label':field.label};
  return <div key={field.key} className="app-field">{label}
   {field.type==='file'?<><input {...common} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={e=>{
      const f=e.target.files?.[0];if(!f)return;
      if(f.size<=0||f.size>10485760||!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.type)){
       setMessage('Choose a JPG, PNG, WEBP or PDF document no larger than 10 MiB.');e.currentTarget.value='';return;
      }
      setMessage('');setFiles(prev=>({...prev,[field.key]:f}));
     }}/>{savedDocuments.includes(field.key)&&<small style={{color:'#07805e'}}>Previously uploaded securely ✓</small>}</>:
    field.type==='select'?<BrandedSelect {...common} value={val} required={field.required} onChange={e=>set(field.key,e.target.value)}><option value="">Select {field.label.toLowerCase()}</option>{field.choices?.map(option=><option key={option}>{option}</option>)}</BrandedSelect>:
    field.type==='textarea'?<textarea {...common} value={val} rows={3} required={field.required} onChange={e=>set(field.key,e.target.value)} placeholder={field.placeholder||'Enter '+field.label.toLowerCase()}/>:
    field.type==='checkbox'?<label className="check"><input type="checkbox" checked={val==='true'} required={field.required} onChange={e=>set(field.key,String(e.target.checked))}/> {field.label}</label>:
    <input {...common} type={field.type||'text'} value={val} onChange={e=>set(field.key,e.target.value)}
       min={field.type==='number'?0:undefined} required={field.required} placeholder={field.placeholder||'Enter '+field.label.toLowerCase()}/>}
  </div>;
 }
 const heading=formHeadings[slug]||definition.title;
 const headingLead=heading.endsWith(' for '+definition.brand)?heading.slice(0,-(' for '+definition.brand).length):heading;
 return <main className="application-scene">
  <nav className="app-crumb" aria-label="Breadcrumb"><ol><li className="app-crumb-first"><a href="https://www.landshopnigeria.com"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 11.2 12 4l9 7.2V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="currentColor"/></svg><span>Home</span></a></li><li className="app-crumb-mid"><Link href="/applications">Landshop Application Center</Link></li><li className="app-crumb-current" aria-current="page"><span>{heading}</span></li></ol></nav>
  <div className="application-wrap"><div className="application-sheet">
   <div className="application-head">
    <img className="application-brand" src={'/media/brand-'+slug+'-clear.webp'} alt={'Landshop and '+definition.brand+' product logo'} width={430} height={79}/>
    <h1>{headingLead} for <strong>{definition.brand}</strong></h1><p>Fields marked * are required. Your answers are saved each time you select Save &amp; Next.</p>
   </div>
   <div className="application-body">
    {loading?<p role="status">Checking for an existing saved application…</p>:null}
    {!loading&&authenticated===false?<section className="application-account" aria-labelledby="account-title">
     <div className="progress-title"><strong>Step 1 of {definition.steps.length+1}</strong><span>Your account</span></div>
     {verifyEmail?<div role="status" className="application-account-sent"><h2 id="account-title">Check your email</h2>
       <p>We sent a link to <strong>{verifyEmail}</strong>. Open it to confirm your account. It brings you straight back here to finish your application, and your dashboard is ready.</p></div>
     :<><h2 id="account-title">Create your Landshop account</h2>
      <p>You will use these details to log in and follow this application from your dashboard.</p>
      <form className="application-grid app-rows" onSubmit={e=>{e.preventDefault();void createAccount()}}>
       <div className="app-row app-row-seventy">       <div className="app-field"><label htmlFor="acct-username">Username *</label><input id="acct-username" required autoComplete="username" pattern="[A-Za-z][A-Za-z0-9_.]{2,29}" value={account.username} onChange={e=>setAccount(a=>({...a,username:e.target.value}))} placeholder="Choose a username"/></div>
       <div className="app-field"><label htmlFor="acct-email">Email *</label><input id="acct-email" type="email" required autoComplete="email" value={account.email} onChange={e=>setAccount(a=>({...a,email:e.target.value}))} placeholder="you@example.com"/></div></div>
       <div className="app-row app-row-pair"><div className="app-field"><label htmlFor="acct-password">Password *</label><input id="acct-password" type="password" required minLength={12} autoComplete="new-password" value={account.password} onChange={e=>setAccount(a=>({...a,password:e.target.value}))} placeholder="At least 12 characters"/></div>
       <div className="app-field"><label htmlFor="acct-confirm">Confirm password *</label><input id="acct-confirm" type="password" required minLength={12} autoComplete="new-password" value={account.confirm} onChange={e=>setAccount(a=>({...a,confirm:e.target.value}))} placeholder="Type it again"/></div>
       </div>
       <div className="application-actions"><Link href="/applications" className="action app-prev">← Previous</Link><button type="submit" className="action app-next" disabled={busy}>{busy?'Saving…':'Save & Next →'}</button></div>
      </form>
      <p className="app-message">Already have an account? <a href="https://portal.landshopnigeria.com" style={{fontWeight:800,color:'#006d58'}}>Sign in</a></p></>}
     <p role="status" aria-live="polite" className="app-message">{message}</p>
    </section>:null}
    {authenticated!==false&&<>
    <div className="progress-title"><strong>Step {step+1} of {definition.steps.length}</strong><span>{definition.steps[step].name}</span></div>
    <div className="step-progress">{definition.steps.map((s,i)=><button key={s.name} aria-label={'Open '+s.name} disabled={i>step} className={i===step?'current':''} onClick={()=>setStep(i)}><span>{i+1}</span><small>{s.name}</small></button>)}</div>
    {fields.length?<div className="application-grid app-rows">{fieldRows(fields).map((row,i)=><div key={i} className={"app-row app-row-"+row.kind}>{row.fields.map(input)}</div>)}</div>:
     <section className="application-review"><h2>Review your application</h2><p>Check the details below before submission. Government ID and financial evidence remain private and accessible only to authorized reviewers.</p>
       <dl>{Object.entries(answers).filter(([k])=>!k.endsWith('_accepted')&&k!=='form_slug').map(([k,v])=><div key={k}><dt>{k.replaceAll('_',' ')}</dt><dd>{v}</dd></div>)}</dl>
       <p>Only submit once the declaration and required documents are complete.</p>
     </section>}
    <div className="application-actions">{step===0?<Link href="/applications" className="action app-prev" aria-label="Previous: back to the Application Center">← Previous</Link>:<button type="button" className="action app-prev" disabled={busy||loading||submitted} onClick={()=>{setStep(x=>x-1);setMessage('');window.scrollTo({top:0,behavior:'smooth'})}}>← Previous</button>}
     {step<definition.steps.length-1?<button type="button" className="action app-next" disabled={busy||loading||submitted} onClick={()=>void saveAndNext()}>{busy?'Saving…':'Save & Next →'}</button>
       :<button type="button" className="action app-next" disabled={busy||loading||submitted} onClick={submit}>Submit →</button>}
    </div><p role="status" aria-live="polite" className="app-message">{message}</p><p role="status" className="app-message">{autosaveStatus}</p>{submitted&&<p><a href="https://app.landshopnigeria.com/dashboard/applications">View My Applications →</a></p>}
    </>}
   </div>
  </div>
  </div></main>;
}
