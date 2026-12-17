// Server-only additions to identity-check: mailbox (MX) lookup and one-time-code proof.
// Never import in browser code.
import {resolveMx,resolve4,resolve6} from 'node:dns/promises';
import {checkIdentity,type CheckIssue,type CheckResult,type IdentityInput} from './identity-check';
import {verifyOtpProof} from './otp-proof';

const MX_CACHE=new Map<string,{ok:boolean|null;at:number}>();
const KNOWN_GOOD=new Set(['gmail.com','yahoo.com','yahoo.co.uk','hotmail.com','outlook.com','live.com','icloud.com','me.com','aol.com','protonmail.com','proton.me','ymail.com','msn.com','googlemail.com','landshopnigeria.com','landshop.ng']);
function withTimeout<T>(p:Promise<T>,ms:number){return Promise.race([p,new Promise<never>((_,r)=>setTimeout(()=>r(new Error('timeout')),ms))])}

/** true = domain accepts mail, false = domain cannot receive mail, null = could not tell (timeout). */
export async function domainAcceptsMail(domain:string):Promise<boolean|null>{
 if(KNOWN_GOOD.has(domain))return true;
 const hit=MX_CACHE.get(domain);
 if(hit&&Date.now()-hit.at<6*3600_000)return hit.ok;
 let ok:boolean|null;
 try{
  const mx=await withTimeout(resolveMx(domain),2500);
  ok=mx.some(r=>r.exchange&&r.exchange!=='.');
 }catch(error){
  const code=(error as {code?:string}).code;
  if(code==='ENOTFOUND'||code==='ENODATA'){
   // RFC 5321: a domain with no MX but an address record can still receive mail.
   try{const a=await withTimeout(resolve4(domain).catch(()=>resolve6(domain)),1500);ok=a.length>0}catch{ok=false}
  }else ok=null;
 }
 if(MX_CACHE.size>5000)MX_CACHE.clear();
 MX_CACHE.set(domain,{ok,at:Date.now()});
 return ok;
}

export type ServerCheckOptions=IdentityInput&{
 /** Purpose name agreed with the one-time-code service (contact, inspection, signup...). */
 otpPurpose?:string;
 emailProof?:unknown;
 phoneProof?:unknown;
};
export type ServerCheckResult=CheckResult&{emailVerified:boolean;phoneVerified:boolean};

/** Owner switches (server env). Default off so forms keep working while channels are off. */
export const otpSwitches=()=>({
 email:process.env.LANDSHOP_FORM_EMAIL_OTP_REQUIRED==='true',
 phone:process.env.LANDSHOP_FORM_PHONE_OTP_REQUIRED==='true',
});

export async function checkIdentityServer(opts:ServerCheckOptions):Promise<ServerCheckResult>{
 const base=checkIdentity(opts);
 const issues:CheckIssue[]=[...base.issues];
 const email=base.normalized.email;
 if(email&&!issues.some(i=>i.field==='email'&&i.verdict==='block')){
  const accepts=await domainAcceptsMail(email.split('@')[1]);
  if(accepts===false)issues.push({field:'email',code:'email_no_mailbox',verdict:'block',message:'That email domain cannot receive email. Please check the spelling or use another address.'});
  else if(accepts===null)issues.push({field:'email',code:'email_unconfirmed_domain',verdict:'review',message:'Could not confirm the email domain at submission time.'});
 }
 let emailVerified=false,phoneVerified=false;
 const purpose=opts.otpPurpose||'form_verify';
 const safeVerify=(token:unknown,to:string)=>{try{return typeof token==='string'&&token?verifyOtpProof(token,{to,purpose}).ok:false}catch{return false}};
 if(email)emailVerified=safeVerify(opts.emailProof,email);
 if(base.normalized.phone)phoneVerified=safeVerify(opts.phoneProof,base.normalized.phone);
 const sw=otpSwitches();
 if(sw.email&&email&&!emailVerified)issues.push({field:'email',code:'email_unverified',verdict:'block',message:'Please confirm your email address with the code we send you.'});
 if(sw.phone&&base.normalized.phone&&!phoneVerified)issues.push({field:'phone',code:'phone_unverified',verdict:'block',message:'Please confirm your phone number with the code we send you.'});
 const verdict=issues.some(i=>i.verdict==='block')?'block':issues.length?'review':'ok';
 return {verdict,issues,normalized:base.normalized,emailVerified,phoneVerified};
}

/** Compact, PII-free summary stored with the submission for staff review. */
export function checkSummary(r:ServerCheckResult){
 return {verdict:r.verdict,flags:r.issues.map(i=>i.code),email_verified:r.emailVerified,phone_verified:r.phoneVerified,checked_at:new Date().toISOString(),version:1};
}
