// Tracked link redirect for Landshop messages. Records the click, then sends the
// reader on. Only Landshop addresses are ever redirected to.
import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
const HOME='https://www.landshopnigeria.com/';
const BOT=/bot|crawl|spider|preview|scan|proofpoint|mimecast|barracuda|safelinks|slurp|headless|facebookexternalhit|whatsapp/i;
function family(ua:string){
 if(/edg\//i.test(ua))return 'edge';if(/chrome\//i.test(ua))return 'chrome';if(/safari\//i.test(ua))return 'safari';
 if(/firefox\//i.test(ua))return 'firefox';return ua?'other':'unknown';
}
function safeTarget(raw:unknown){
 if(typeof raw!=='string')return HOME;
 try{const u=new URL(raw);return u.protocol==='https:'&&(u.hostname==='landshopnigeria.com'||u.hostname.endsWith('.landshopnigeria.com'))?u.toString():HOME}catch{return HOME}
}
export async function GET(request:Request,{params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'};
 if(!/^[A-Za-z0-9_-]{16,64}$/.test(token))return NextResponse.redirect(HOME,{status:302,headers});
 const url=process.env.LANDSHOP_SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.LANDSHOP_SUPABASE_SECRET_KEY||process.env.LANDSHOP_SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return NextResponse.redirect(HOME,{status:302,headers});
 const ua=request.headers.get('user-agent')||'';
 try{
  const res=await fetch(`${url}/rest/v1/rpc/landshop_comm_click`,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(4000),
   headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_ua_family:family(ua),p_bot:BOT.test(ua)||!ua})});
  const target=res.ok?await res.json():null;
  return NextResponse.redirect(safeTarget(target),{status:302,headers});
 }catch{return NextResponse.redirect(HOME,{status:302,headers})}
}
