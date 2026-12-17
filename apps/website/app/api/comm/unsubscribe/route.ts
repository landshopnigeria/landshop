// Unsubscribe from Landshop marketing messages. POST only, so link scanners that
// open emails cannot unsubscribe people by accident. Also serves RFC 8058 one-click.
import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const q=new URL(request.url).searchParams;
 let token=q.get('token')||'',channel=q.get('channel')||'all';
 const type=request.headers.get('content-type')||'';
 try{
  if(type.includes('application/json')){const b=await request.json();token=String(b?.token||token);channel=String(b?.channel||channel)}
  else if(type.includes('form')){const f=await request.formData();token=String(f.get('token')||token);channel=String(f.get('channel')||channel)}
 }catch{return NextResponse.json({ok:false},{status:400,headers})}
 if(!UUID.test(token)||!['email','whatsapp','sms','all'].includes(channel))return NextResponse.json({ok:false},{status:400,headers});
 const url=process.env.LANDSHOP_SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.LANDSHOP_SUPABASE_SECRET_KEY||process.env.LANDSHOP_SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return NextResponse.json({ok:false},{status:503,headers});
 const res=await fetch(`${url}/rest/v1/rpc/landshop_comm_unsubscribe`,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(5000),
  headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_channel:channel})}).catch(()=>null);
 if(!res?.ok)return NextResponse.json({ok:false},{status:503,headers});
 const ok=await res.json();
 return NextResponse.json({ok:ok===true},{status:ok===true?200:404,headers});
}
