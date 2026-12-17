import {accountHome} from '../../../../../packages/shared/account-home';
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const portalOrigin='https://portal.landshopnigeria.com';
function callbackFailure(reason:string){
 return NextResponse.redirect(new URL('/?error='+reason,portalOrigin),
  {headers:{'Cache-Control':'private, no-store, max-age=0'}});
}

export async function GET(request:NextRequest) {
 const code=request.nextUrl.searchParams.get('code');
 const tokenHash=request.nextUrl.searchParams.get('token_hash');
 const type=request.nextUrl.searchParams.get('type');
 const origin='https://portal.landshopnigeria.com';
 if(!code && !tokenHash)return callbackFailure('missing_code');
 // Keep the response object that receives authentication cookies.
 const response=NextResponse.redirect('https://app.landshopnigeria.com/dashboard');
 response.headers.set('Cache-Control','no-store');
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return callbackFailure('configuration');
 const supabase=createServerClient(url,key,{
   cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},
   cookies:{
     getAll(){return request.cookies.getAll()},
     setAll(changes){changes.forEach(({name,value,options})=>{
     request.cookies.set(name,value);
     response.cookies.set(name,value,options);
   })}
   }
 });
 let error:null|unknown=null;
 if(code){const result=await supabase.auth.exchangeCodeForSession(code);error=result.error}
 else if(tokenHash && (type==='signup'||type==='recovery'||type==='invite'||type==='email_change'||type==='magiclink')){
   const result=await supabase.auth.verifyOtp({token_hash:tokenHash,type:type==='magiclink'?'magiclink':type});
   error=result.error;
 }else{return callbackFailure('invalid_callback')}
 if(error)return callbackFailure('auth_callback');
 if(type==='recovery')response.headers.set('Location',origin+'/update-password');
 else{
  // Metadata controls UX routing only, never permissions.
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user)return callbackFailure('session_unavailable');
  // A Google OAuth invite can arrive via the callback URL. Attribution is
  // one-time, server-validated and never grants rewards or privileges.
  const invite=(request.nextUrl.searchParams.get('ref')||'').trim().toUpperCase();
  if(user?.email_confirmed_at && /^(LSP[0-9]{2,12}|LANDSHOP[0-9]{2,12})$/.test(invite) &&
      user.user_metadata?.staff_signup!==true) {
    await supabase.rpc('landshop_claim_signup_referral',{p_code:invite});
  }
  const landing=await accountHome(supabase,user);
  // Preserve mobile-app context only for ordinary customer accounts.
  // Privileged staff and management routes always use their verified landing.
  const mobileRequested=request.nextUrl.searchParams.get('mobile')==='1' ||
   request.cookies.get('landshop_mobile_flow')?.value==='1';
  // This cookie carries a UI return preference only, never authorization.
  response.cookies.set('landshop_mobile_flow','',{path:'/auth/callback',maxAge:0,sameSite:'lax',secure:true});
  // A customer who verified their email from a product form returns to that form,
  // where their answers wait on the device. Only known portal form paths are allowed.
  const resume=request.nextUrl.searchParams.get('next')||'';
  const resumeForm=landing==='/dashboard'&&/^\/applications\/[a-z-]{3,40}$/.test(resume);
  response.headers.set('Location',resumeForm?origin+resume+'?verified=1'
   :mobileRequested&&landing==='/dashboard'
   ?origin+'/mobile-app?screen=home'
   :'https://app.landshopnigeria.com'+landing);
 }
 return response;
}
