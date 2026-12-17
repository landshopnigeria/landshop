import {createClient} from '@supabase/supabase-js';
import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {recordInbound,recordReceipt} from '../../../../../lib/comm-inbound';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff'};
function eq(a:string,b:string){
 const x=Buffer.from(a,'utf8'),y=Buffer.from(b,'utf8');
 return x.length===y.length&&timingSafeEqual(x,y);
}
function client(){
 const url=process.env.LANDSHOP_SUPABASE_URL,secret=process.env.LANDSHOP_SUPABASE_SECRET_KEY||process.env.LANDSHOP_SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!secret||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))return null;
 return createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
}
export function GET(request:Request){
 const token=process.env.LANDSHOP_WHATSAPP_WEBHOOK_VERIFY_TOKEN;
 if(!token)return new Response(null,{status:503,headers});
 const url=new URL(request.url);
 const provided=url.searchParams.get('hub.verify_token')||'';
 const mode=url.searchParams.get('hub.mode');
 const challenge=url.searchParams.get('hub.challenge');
 if(mode!=='subscribe'||!provided||!eq(provided,token)||!challenge||!(/^[0-9]{1,50}$/.test(challenge)))
  return new Response(null,{status:403,headers});
 return new Response(challenge,{status:200,headers:{...headers,'Content-Type':'text/plain;charset=UTF-8'}});
}
export async function POST(request:Request){
 const secret=process.env.LANDSHOP_WHATSAPP_APP_SECRET;
 if(!secret)return new Response(null,{status:503,headers});
 if(Number(request.headers.get('content-length')||0)>65536)return new Response(null,{status:413,headers});
 const raw=await request.text();
 if(Buffer.byteLength(raw,'utf8')>65536)return new Response(null,{status:413,headers});
 const provided=request.headers.get('x-hub-signature-256')||'';
 const calculated='sha256='+createHmac('sha256',secret).update(raw,'utf8').digest('hex');
 if(!eq(provided,calculated))return new Response(null,{status:401,headers});
 let body:unknown;
 try{body=JSON.parse(raw)}catch{return new Response(null,{status:400,headers})}
 if(!body||typeof body!=='object'||Array.isArray(body))return new Response(null,{status:400,headers});
 const db=client();
 if(!db)return new Response(null,{status:503,headers});
 type ProviderStatus={id?:string;status?:string;timestamp?:string};
 type InboundMessage={id?:string;from?:string;timestamp?:string;type?:string;text?:{body?:string};button?:{text?:string};interactive?:{button_reply?:{title?:string}}};
 type ProviderPayload={entry?:{changes?:{value?:{statuses?:ProviderStatus[];messages?:InboundMessage[]}}[]}[]};
 const root=body as ProviderPayload;
 if(root.entry!==undefined&&!Array.isArray(root.entry))return new Response(null,{status:400,headers});
 const entries=root.entry||[];
 if(entries.length>20)return new Response(null,{status:413,headers});
 const statuses:ProviderStatus[]=[];
 const inbound:InboundMessage[]=[];
 for(const entry of entries){
  if(!entry||typeof entry!=='object'||!Array.isArray(entry.changes))
   return new Response(null,{status:400,headers});
  if(entry.changes.length>25)return new Response(null,{status:413,headers});
  for(const change of entry.changes){
   const value=change?.value;
   if(!value||typeof value!=='object')continue;
   if(Array.isArray(value.messages))inbound.push(...value.messages.slice(0,50));
   if(value.statuses===undefined)continue;
   if(!Array.isArray(value.statuses))return new Response(null,{status:400,headers});
   if(statuses.length+value.statuses.length>50)return new Response(null,{status:413,headers});
   statuses.push(...value.statuses);
  }
 }
 for(const item of statuses){
  if(!item||typeof item!=='object')continue;
  const id=typeof item.id==='string'?item.id:'';
  const status=typeof item.status==='string'?item.status:'';
  if(!/^wamid\.[A-Za-z0-9_=+/.-]{10,230}$/.test(id))continue;
  if(!['sent','delivered','read','failed'].includes(status))continue;
  const {data:outbox,error:lookupError}=await db.from('landshop_comm_outbox')
   .select('id,status').eq('channel','whatsapp').eq('provider_message_id',id).maybeSingle();
  if(lookupError)return new Response(null,{status:503,headers});
  if(!outbox)continue;
  const seconds=typeof item.timestamp==='string'&&/^[0-9]{9,14}$/.test(item.timestamp)
   ?Number(item.timestamp):NaN;
  const moment=Number.isSafeInteger(seconds)&&seconds>=946684800&&seconds<=253402300799
   ?new Date(seconds*1000):null;
  const when=moment&&!Number.isNaN(moment.valueOf())
   ?moment.toISOString():new Date().toISOString();
  // WhatsApp "read" is only reported when the customer allows read receipts.
  const eventName=status==='sent'?'accepted':status;
  const eventId=createHash('sha256').update(id+':'+status+':'+(item.timestamp||'')).digest('hex');
  const {error:insertError}=await db.from('landshop_comm_delivery_events').upsert({
   outbox_id:outbox.id,event_name:eventName,provider_event_id:eventId,occurred_at:when
  },{onConflict:'outbox_id,event_name,provider_event_id',ignoreDuplicates:true});
  if(insertError)return new Response(null,{status:503,headers});
  if(status==='read'){
   await db.from('landshop_comm_outbox').update({read_at:when,updated_at:new Date().toISOString()}).eq('id',outbox.id).is('read_at',null);
  }
  if(status==='delivered'||status==='read'){
   const {error:updateError}=await db.from('landshop_comm_outbox').update({
    status:'delivered',delivered_at:when,updated_at:new Date().toISOString()
   }).eq('id',outbox.id).in('status',['accepted','delivered']);
   if(updateError)return new Response(null,{status:503,headers});
  }else if(status==='failed'){
   const {error:updateError}=await db.from('landshop_comm_outbox').update({
    status:'failed',updated_at:new Date().toISOString()
   }).eq('id',outbox.id).eq('status','accepted');
   if(updateError)return new Response(null,{status:503,headers});
  }
 }
 // Customer replies: stored in the inbox; STOP opts the customer out.
 for(const m of inbound){
  if(!m||typeof m!=='object')continue;
  const id=typeof m.id==='string'?m.id:'';
  const from=typeof m.from==='string'?m.from.replace(/\D/g,''):'';
  if(!/^wamid\.[A-Za-z0-9_=+/.-]{10,230}$/.test(id)||!/^[1-9][0-9]{7,14}$/.test(from))continue;
  const text=String(m.text?.body??m.button?.text??m.interactive?.button_reply?.title??('['+(m.type||'message')+' received]')).slice(0,4000);
  const seconds=typeof m.timestamp==='string'&&/^[0-9]{9,14}$/.test(m.timestamp)?Number(m.timestamp):NaN;
  const at=Number.isSafeInteger(seconds)?new Date(seconds*1000).toISOString():new Date().toISOString();
  const fresh=await recordReceipt(db,'meta_cloud',id,'inbound_message',raw);
  if(!fresh)continue;
  const ok=await recordInbound(db,{channel:'whatsapp',phone:from,text,providerMessageId:id,at});
  if(!ok)return new Response(null,{status:503,headers});
 }
 return new Response(null,{status:200,headers});
}
