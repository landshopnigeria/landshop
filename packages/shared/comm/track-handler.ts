// Server handler for consented behaviour events, shared by the website, portal and
// dashboard (/api/comm/track on each). The browser sends small batches; this server
// verifies who is signed in from the session cookie and writes with the service role.
// Anonymous visitors stay anonymous: no cookie, no identity.
import {createClient} from '@supabase/supabase-js';
import {createServerClient} from '@supabase/ssr';
import {createHash} from 'node:crypto';

const NO_STORE={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const users=new Map<string,{id:string|null;at:number}>();
const perIp=new Map<string,number[]>();

function cookies(header:string){
 return header.split(/;\s*/).filter(Boolean).map(p=>{const i=p.indexOf('=');return {name:p.slice(0,i),value:decodeURIComponent(p.slice(i+1))}}).filter(c=>c.name);
}
async function verifiedUser(cookieHeader:string,url:string,anonKey:string){
 const auth=cookies(cookieHeader).filter(c=>/^sb-[a-z0-9]+-auth-token(\.\d+)?$/.test(c.name));
 if(!auth.length)return null;
 const key=createHash('sha256').update(auth.map(c=>c.value).join('|')).digest('hex');
 const hit=users.get(key);
 if(hit&&Date.now()-hit.at<5*60*1000)return hit.id;
 const sb=createServerClient(url,anonKey,{cookies:{getAll:()=>auth,setAll:()=>{}}});
 const {data}=await sb.auth.getUser().catch(()=>({data:{user:null}} as any));
 const id=data?.user?.id||null;
 users.set(key,{id,at:Date.now()});if(users.size>5000)users.clear();
 return id;
}

export async function handleTrack(request:Request,app:'website'|'portal'|'dashboard'){
 if(Number(request.headers.get('content-length')||0)>8192)return new Response(null,{status:413,headers:NO_STORE});
 const url=process.env.LANDSHOP_SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'';
 const service=process.env.LANDSHOP_SUPABASE_SECRET_KEY||process.env.LANDSHOP_SUPABASE_SERVICE_ROLE_KEY||'';
 const anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'';
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)||!service)return new Response(null,{status:204,headers:NO_STORE});
 const ip=(request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')||'?').split(',')[0].trim();
 const now=Date.now(),list=(perIp.get(ip)||[]).filter(t=>now-t<60000);
 if(list.length>=60)return new Response(null,{status:429,headers:NO_STORE});
 list.push(now);perIp.set(ip,list);if(perIp.size>5000)perIp.clear();
 let body:any;
 try{body=JSON.parse(await request.text())}catch{return new Response(null,{status:400,headers:NO_STORE})}
 const session=String(body?.session||'');
 const events=Array.isArray(body?.events)?body.events.slice(0,20):[];
 if(!/^[A-Za-z0-9_-]{16,64}$/.test(session)||!events.length)return new Response(null,{status:400,headers:NO_STORE});
 const user=anon?await verifiedUser(request.headers.get('cookie')||'',url,anon):null;
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 for(const e of events){
  if(!e||typeof e.event!=='string')continue;
  await db.rpc('landshop_track_event',{p_session:session,p_event:e.event.slice(0,40),p_product:typeof e.product==='string'?e.product.slice(0,80):null,p_app:app,
   p_path:typeof e.path==='string'?e.path.slice(0,300):null,p_referrer_host:typeof e.referrer_host==='string'?e.referrer_host.slice(0,120):null,
   p_properties:e.props&&typeof e.props==='object'?e.props:{},p_user:user});
 }
 return new Response(null,{status:204,headers:NO_STORE});
}
