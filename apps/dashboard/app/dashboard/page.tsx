import {accountHome} from '../../../../packages/shared/account-home';
import CustomerDashboard from './CustomerDashboard';
import {redirect} from 'next/navigation';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import './customer-r4.css';
import {verifiedFromMiddleware} from '../../lib/verified-session';

export const dynamic='force-dynamic';
export const metadata={title:'My Landshop | Customer Dashboard'};
export default async function Dashboard(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return <main><h1>Landshop</h1><p>Customer account configuration is incomplete.</p></main>;
 const store=await cookies();
 const db=createServerClient(url,key,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},
  cookies:{getAll(){return store.getAll()},setAll(changes){try{changes.forEach(({name,value,options})=>store.set(name,value,options))}catch{}}}});
 // Speed round (17 Dec 2026): the middleware's verified check is reused when present, and the
 // dashboard data loads at the same time as the "where does this account belong" check instead
 // of after it. All reads still use the customer's own session, so row-level security applies.
 const fromMiddleware=await verifiedFromMiddleware();
 const userPromise=db.auth.getUser();
 // Without the middleware's verified id, confirm the user first, exactly as before.
 const uid=fromMiddleware?.id||(await userPromise).data.user?.id;
 if(!uid)redirect('https://portal.landshopnigeria.com/');
 const homePromise=userPromise.then(({data:{user:checked}})=>checked&&checked.id===uid?accountHome(db,checked,fromMiddleware?.state):'/staff/sign-in');
 // Owner round 4 (16 Dec 2026): Overview, My investment, My account, Referral, Earnings. Nothing about browsing property.
 const [home,profileRes,appsRes,codeRes,summaryRes,walletRes,referralActivityRes,rewardHistoryRes,paymentsRes,photoRes]=await Promise.all([
  homePromise,
  db.from('profiles').select('full_name,kyc_status').eq('id',uid).maybeSingle(),
  db.from('applications').select('id,kind,status,created_at,answers').eq('applicant_id',uid).order('created_at',{ascending:false}).limit(20),
  db.from('referral_codes').select('code').eq('user_id',uid).maybeSingle(),
  db.rpc('landshop_referral_summary'),
  db.from('referral_wallets').select('available_kobo,pending_kobo,lifetime_earned_kobo').eq('user_id',uid).maybeSingle(),
  db.rpc('landshop_referral_activity',{p_limit:15}),
  db.from('referral_reward_events').select('id,created_at,approved_at,description,status,direction,amount_kobo,source_transaction_id').eq('user_id',uid).order('created_at',{ascending:false}).limit(12),
  db.from('landshop_payment_intents').select('id,amount_kobo,purpose,status,verified_at,created_at')
   .eq('customer_id',uid).order('created_at',{ascending:false}).limit(60),
  db.from('application_documents').select('object_path,created_at').eq('applicant_id',uid).eq('document_type','passport_photo').order('created_at',{ascending:false}).limit(1)
 ]);
 const {data:{user},error}=await userPromise;
 if(error||!user||user.id!==uid)redirect('https://portal.landshopnigeria.com/');
 if(home!=='/dashboard')redirect(home);
 // The passport photo the customer uploaded in their application is their profile picture.
 let photo:string|null=null;
 const photoPath=photoRes.data?.[0]?.object_path;
 if(photoPath){const signed=await db.storage.from('landshop-applications').createSignedUrl(photoPath,3600);photo=signed.data?.signedUrl||null}
 const profile=profileRes.data;
 const fullName=profile?.full_name||user.user_metadata?.full_name||user.user_metadata?.username||user.email?.split('@')[0]||'Member';
 const summary=Array.isArray(summaryRes.data)?summaryRes.data[0]||null:null;
 return <CustomerDashboard
  brand={{home:'https://www.landshopnigeria.com',logo:'/media/logo-transparent.png'}}
  user={{fullName,email:user.email||'',username:String(user.user_metadata?.username||''),kyc:profile?.kyc_status||'not_started',photo,joined:user.created_at}}
  applications={(appsRes.data||[]) as {id:string;kind:string;status:string;created_at:string;answers:Record<string,string>|null}[]}
  payments={(paymentsRes.data||[]) as {id:string;amount_kobo:number;purpose:string;status:string;verified_at:string|null;created_at:string}[]}
  wallet={walletRes.error?null:{available:Number(walletRes.data?.available_kobo??0),pending:Number(walletRes.data?.pending_kobo??0),lifetime:Number(walletRes.data?.lifetime_earned_kobo??0)}}
  referral={{code:codeRes.data?.code||null,summary,activity:referralActivityRes.data||[],rewards:rewardHistoryRes.data||[]}}
 />;
}
