import {accountHome} from '../../../../packages/shared/account-home';
import CustomerDashboard from './CustomerDashboard';
import {redirect} from 'next/navigation';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import type {PortalData} from './portal-types';
import './customer-r4.css';
import './customer-platform.css';
import {verifiedFromMiddleware} from '../../lib/verified-session';

export const dynamic='force-dynamic';
export const metadata={title:'My Landshop | Customer Portal'};

/**
 * Customer portal (owner directive 17 Dec 2026): fifteen sections, all read from the
 * signed-in customer's own records. Row level security and SECURITY DEFINER functions
 * decide what each query returns; nothing here trusts the browser.
 * Every query degrades to an empty/unavailable state so the page still renders if a
 * newer database function has not been released yet.
 */
export default async function Dashboard(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return <main><h1>Landshop</h1><p>Customer account configuration is incomplete.</p></main>;
 const store=await cookies();
 const db=createServerClient(url,key,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},
  cookies:{getAll(){return store.getAll()},setAll(changes){try{changes.forEach(({name,value,options})=>store.set(name,value,options))}catch{}}}});
 // Speed round (17 Dec 2026): reuse the middleware's verified check and load the data at the same
 // time as the "where does this account belong" check. All reads use the customer's own session (RLS).
 const fromMiddleware=await verifiedFromMiddleware();
 const userPromise=db.auth.getUser();
 const uid=fromMiddleware?.id||(await userPromise).data.user?.id;
 if(!uid)redirect('https://portal.landshopnigeria.com/');
 const homePromise=userPromise.then(({data:{user:checked}})=>checked&&checked.id===uid?accountHome(db,checked,fromMiddleware?.state):'/staff/sign-in');
 const [home,profileRes,addressRes,appsRes,historyRes,identityRes,statsRes,walletRes,rewardsRes,investRes,invPaymentsRes,gatewayRes,
  notificationsRes,documentsRes,kycRes,ticketsRes,allocationsRes,assumptionsRes,legacySummaryRes,correctionsRes]=await Promise.all([
  homePromise,
  db.from('profiles').select('full_name,phone,kyc_status,photo_path,date_of_birth,gender,nationality,display_username').eq('id',uid).maybeSingle(),
  db.from('customer_addresses').select('country,state,lga,town,village,street').eq('user_id',uid).eq('is_current',true).maybeSingle(),
  db.from('applications').select('id,kind,status,created_at,updated_at,answers,decision_reason,reference').eq('applicant_id',uid).order('created_at',{ascending:false}).limit(50),
  db.from('application_status_history').select('application_id,old_status,new_status,reason,created_at').order('created_at',{ascending:true}).limit(500),
  db.rpc('landshop_my_referral_identity'),
  db.rpc('landshop_my_referral_stats'),
  db.from('referral_wallets').select('available_kobo,pending_kobo,lifetime_earned_kobo,lifetime_paid_kobo').eq('user_id',uid).maybeSingle(),
  db.from('referral_reward_events').select('id,created_at,approved_at,description,status,direction,amount_kobo').eq('user_id',uid).order('created_at',{ascending:false}).limit(50),
  db.rpc('landshop_my_investments'),
  db.from('investment_payments').select('id,investment_id,amount_kobo,paid_at,method,reference,reversed_at').order('paid_at',{ascending:false}).limit(200),
  db.from('landshop_payment_intents').select('id,reference,amount_kobo,purpose,status,verified_at,created_at').eq('customer_id',uid).order('created_at',{ascending:false}).limit(100),
  db.from('customer_notifications').select('id,kind,title,body,link,created_at,read_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(60),
  db.from('customer_documents').select('id,document_type,file_name,status,size_bytes,created_at,review_note,mime_type').eq('user_id',uid).neq('status','replaced').order('created_at',{ascending:false}).limit(100),
  db.from('kyc_submissions').select('id,status,kind,created_at,reviewed_at').eq('applicant_id',uid).order('created_at',{ascending:false}).limit(1),
  db.from('support_tickets').select('id,ticket_number,subject,status,created_at,updated_at').eq('requester_id',uid).order('created_at',{ascending:false}).limit(30),
  db.from('allocation_cases').select('id,reference,status,allocation_type,peg_identifier,approved_at,created_at').eq('applicant_id',uid).order('created_at',{ascending:false}).limit(30),
  db.from('projection_assumption_sets').select('id,name,category,annual_appreciation_pct,annual_income_yield_pct,source,risk_disclosure,effective_from,approved_at').eq('status','approved'),
  db.rpc('landshop_referral_summary'),
  db.rpc('landshop_my_corrections')
 ]);
 const {data:{user},error}=await userPromise;
 if(error||!user||user.id!==uid)redirect('https://portal.landshopnigeria.com/');
 if(home!=='/dashboard')redirect(home);
 const profile=profileRes.data;
 let photo:string|null=null;
 if(profile?.photo_path){const s=await db.storage.from('landshop-customer-files').createSignedUrl(profile.photo_path,3600);photo=s.data?.signedUrl||null}
 if(!photo){
  // Fall back to the passport photo uploaded with an application (earlier behaviour).
  const p=await db.from('application_documents').select('object_path').eq('applicant_id',user.id).eq('document_type','passport_photo').order('created_at',{ascending:false}).limit(1);
  const path=p.data?.[0]?.object_path;if(path){const s=await db.storage.from('landshop-applications').createSignedUrl(path,3600);photo=s.data?.signedUrl||null}
 }
 // Legacy code path keeps working until the LSP migration is released.
 let identity=identityRes.error?null:identityRes.data as PortalData['identity'];
 if(!identity){const legacy=await db.from('referral_codes').select('code').eq('user_id',user.id).maybeSingle();if(legacy.data?.code)identity={code:legacy.data.code,customer_ref:null,number:null,legacy_code:null,issued_at:user.created_at,status:'active',upline:null}}
 const legacySummary=Array.isArray(legacySummaryRes.data)?legacySummaryRes.data[0]:null;
 const fullName=profile?.full_name||String(user.user_metadata?.full_name||user.user_metadata?.username||user.email?.split('@')[0]||'Member');
 // Defence in depth: keep only rows that belong to this customer's own applications and investments.
 const appIds=new Set((appsRes.data||[]).map(a=>a.id));
 const myInvest=investRes.error?null:((investRes.data||[]) as NonNullable<PortalData['investments']>);
 const invIds=new Set((myInvest||[]).map(i=>i.id));
 const data:PortalData={
  user:{id:user.id,fullName,email:user.email||'',emailVerified:Boolean(user.email_confirmed_at),lastSignIn:user.last_sign_in_at||null,username:profile?.display_username||String(user.user_metadata?.username||''),
   kyc:profile?.kyc_status||'not_started',photo,joined:user.created_at,phone:profile?.phone||'',dob:profile?.date_of_birth||'',gender:profile?.gender||'',nationality:profile?.nationality||''},
  address:addressRes.data||null,
  applications:(appsRes.data||[]) as PortalData['applications'],
  history:((historyRes.data||[]) as PortalData['history']).filter(h=>appIds.has(h.application_id)),
  identity,
  stats:statsRes.error?(legacySummary?{direct:Number(legacySummary.total_referrals)||0,network:Number(legacySummary.total_referrals)||0,levels:1,active:Number(legacySummary.kyc_verified)||0,pending:0,approved_applications:Number(legacySummary.approved_applications)||0,eligible_rewards_kobo:0,paid_rewards_kobo:0}:null):statsRes.data as PortalData['stats'],
  wallet:walletRes.error||!walletRes.data?null:{available:Number(walletRes.data.available_kobo),pending:Number(walletRes.data.pending_kobo),lifetime:Number(walletRes.data.lifetime_earned_kobo),paid:Number(walletRes.data.lifetime_paid_kobo)},
  rewards:(rewardsRes.data||[]) as PortalData['rewards'],
  investments:myInvest,
  investmentPayments:((invPaymentsRes.data||[]) as PortalData['investmentPayments']).filter(p=>invIds.has(p.investment_id)),
  gatewayPayments:(gatewayRes.data||[]) as PortalData['gatewayPayments'],
  notifications:notificationsRes.error?null:(notificationsRes.data||[]) as PortalData['notifications'],
  documents:documentsRes.error?null:(documentsRes.data||[]) as PortalData['documents'],
  kyc:kycRes.data?.[0]||null,
  tickets:(ticketsRes.data||[]) as PortalData['tickets'],
  allocations:(allocationsRes.data||[]) as PortalData['allocations'],
  assumptions:(assumptionsRes.data||[]) as PortalData['assumptions'],
  corrections:correctionsRes.error||!Array.isArray(correctionsRes.data)?[]:correctionsRes.data as PortalData['corrections']
 };
 return <CustomerDashboard brand={{home:'https://www.landshopnigeria.com',logo:'/media/logo-transparent.png'}} data={data}/>;
}
