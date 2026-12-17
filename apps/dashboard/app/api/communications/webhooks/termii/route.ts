import {createClient} from '@supabase/supabase-js';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {recordReceipt,recordInbound} from '../../../../../lib/comm-inbound';

// Termii SMS delivery reports (and inbound SMS where the sender ID supports it).
// Signed with X-Termii-Signature = HMAC-SHA512(payload, secret key)
// (https://developer.termii.com/events-and-reports). An SMS is only ever
// "delivered" or "failed": SMS has no read or open receipt.
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff'};
function client(){
 const url=process.env.LANDSHOP_SUPABASE_URL,key=process.env.LANDSHOP_SUPABASE_SECRET_KEY||process.env.LANDSHOP_SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))return null;
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function signed(raw:string,provided:string,secret:string){
 const digest=createHmac('sha512',secret).update(raw,'utf8').digest();
 const hex=digest.toString('hex'),b64=digest.toString('base64');
 const p=Buffer.from(provided.trim());
 return [hex,b64].some(x=>{const b=Buffer.from(x);return b.length===p.length&&timingSafeEqual(b,p)});
}
const STATUS:Record<string,'delivered'|'failed'|'accepted'>={
 'delivered':'delivered','message sent':'accepted','sent':'accepted',
 'message failed':'failed','rejected':'failed','expired':'failed','dnd active on phone number':'failed'
};
export async function POST(request:Request){
 const secret=process.env.LANDSHOP_TERMII_WEBHOOK_SECRET;
 if(!secret)return new Response(null,{status:503,headers});
 if(Number(request.headers.get('content-length')||0)>16384)return new Response(null,{status:413,headers});
 const raw=await request.text();
 if(Buffer.byteLength(raw,'utf8')>16384)return new Response(null,{status:413,headers});
 if(!signed(raw,request.headers.get('x-termii-signature')||'',secret))return new Response(null,{status:401,headers});
 let body:Record<string,unknown>;
 try{const p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw 0;body=p}catch{return new Response(null,{status:400,headers})}
 const db=client();
 if(!db)return new Response(null,{status:503,headers});
 const messageId=String(body.message_id??body.id??'').slice(0,180);
 if(!/^[A-Za-z0-9_.:-]{4,180}$/.test(messageId))return new Response(null,{status:400,headers});
 const type=String(body.type||'outbound').toLowerCase();
 const fresh=await recordReceipt(db,'termii',messageId+':'+String(body.status||type),type,raw);
 if(!fresh)return new Response(null,{status:200,headers});
 if(type==='inbound'){
  const ok=await recordInbound(db,{channel:'sms',phone:String(body.sender||body.from||''),text:String(body.message||'').slice(0,1000),providerMessageId:messageId,at:new Date().toISOString()});
  return new Response(null,{status:ok?200:503,headers});
 }
 const status=STATUS[String(body.status||'').trim().toLowerCase()];
 if(!status)return new Response(null,{status:200,headers});
 const {data:outbox,error}=await db.from('landshop_comm_outbox').select('id,status').eq('channel','sms').eq('provider_message_id',messageId).maybeSingle();
 if(error)return new Response(null,{status:503,headers});
 if(!outbox)return new Response(null,{status:200,headers});
 const now=new Date().toISOString();
 await db.from('landshop_comm_delivery_events').upsert({outbox_id:outbox.id,event_name:status,provider_event_id:'termii:'+messageId+':'+status,occurred_at:now,
  detail:status==='failed'?{reason:String(body.status).slice(0,120)}:null},{onConflict:'outbox_id,event_name,provider_event_id',ignoreDuplicates:true});
 if(status==='delivered')await db.from('landshop_comm_outbox').update({status:'delivered',delivered_at:now,updated_at:now}).eq('id',outbox.id).in('status',['accepted','delivered']);
 if(status==='failed')await db.from('landshop_comm_outbox').update({status:'failed',failed_at:now,failure_reason:('SMS not delivered: '+String(body.status)).slice(0,240),updated_at:now}).eq('id',outbox.id).eq('status','accepted');
 return new Response(null,{status:200,headers});
}
