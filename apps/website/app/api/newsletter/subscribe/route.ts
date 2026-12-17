import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {publicFormThrottle,publicEmailThrottle} from '../../../../lib/public-abuse-guard';
import {checkIdentityServer} from '../../../../../../packages/shared/identity-check-server';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200,cors?:string)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(cors?{'Access-Control-Allow-Origin':cors,'Vary':'Origin'}:{})}});
// Owner round 6: the same footer (with this newsletter strip) also appears on the portal.
const PORTAL='https://portal.landshopnigeria.com';
export function OPTIONS(req:NextRequest){
 if(req.headers.get('origin')!==PORTAL)return new NextResponse(null,{status:403});
 return new NextResponse(null,{status:204,headers:{'Access-Control-Allow-Origin':PORTAL,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'}});
}
export async function POST(req:NextRequest){
 const res=await handle(req);
 if(req.headers.get('origin')===PORTAL){res.headers.set('Access-Control-Allow-Origin',PORTAL);res.headers.set('Vary','Origin')}
 return res;
}
async function handle(req:NextRequest){
 const throttle=publicFormThrottle(req,'newsletter',28);
 if(throttle)return throttle;
 const origin=req.headers.get('origin');
 const allowed=new Set(['https://www.landshopnigeria.com','https://landshopnigeria.com',PORTAL,'http://localhost:3000']);
 if(origin&&!allowed.has(origin))return reply({ok:false,message:'Invalid request origin.'},403);
 const length=Number(req.headers.get('content-length')||'0');
 if(length>2048)return reply({ok:false,message:'Request too large.'},413);
 let data:{email?:unknown;website?:unknown};
 try{
  const body=await req.text();
  if(body.length>2048)return reply({ok:false,message:'Request too large.'},413);
  const parsed:unknown=JSON.parse(body);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return reply({ok:false,message:'Invalid request.'},400);
  data=parsed as typeof data;
 }catch{return reply({ok:false,message:'Invalid request.'},400)}
 if(typeof data.website==='string'&&data.website.trim())return reply({ok:true},200);
 const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
 if(email.length<5||email.length>254||!(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)))
  return reply({ok:false,message:'Enter a valid email address.'},400);
 const emailThrottle=publicEmailThrottle(email,'newsletter',5);
 if(emailThrottle)return emailThrottle;
 // Owner request 17 Dec 2026: no throwaway, test or mistyped inboxes.
 const check=await checkIdentityServer({email,otpPurpose:'form_verify',emailProof:(data as Record<string,unknown>).email_proof});
 const blocked=check.issues.find(i=>i.verdict==='block');
 if(blocked)return reply({ok:false,message:blocked.message},422);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return reply({ok:false,message:'Subscription service is temporarily unavailable.'},503);
 try{
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error}=await client.rpc('landshop_newsletter_subscribe',{p_email:email,p_source:'global-footer'});
  if(error)throw error;
  return reply({ok:true,message:'Subscription saved.'},201);
 }catch{return reply({ok:false,message:'We could not complete your subscription right now.'},503)}
}
