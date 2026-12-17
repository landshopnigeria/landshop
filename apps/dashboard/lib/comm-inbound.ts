import type {SupabaseClient} from '@supabase/supabase-js';
import {createHash} from 'node:crypto';
import {isOptOutKeyword,isOptInKeyword,normalisePhone} from '../../../packages/shared/comm/sms.mjs';

// Server-only helpers shared by the provider webhooks (service-role client).

/** Idempotent webhook receipt. Returns false if this provider event was already handled. */
export async function recordReceipt(db:SupabaseClient,provider:'postmark'|'meta_cloud'|'termii',eventId:string,eventType:string,raw:string){
 const {error}=await db.from('landshop_comm_webhook_receipts').insert({
  provider,provider_event_id:eventId.slice(0,200),event_type:eventType.slice(0,60),signature_valid:true,
  payload_sha256:createHash('sha256').update(raw).digest('hex'),outcome:'processed',processed_at:new Date().toISOString()
 });
 if(error&&error.code==='23505')return false;
 return !error;
}

async function findContactByPhone(db:SupabaseClient,phone:string){
 const n=normalisePhone(phone);
 if(!n)return null;
 const local='0'+n.slice(3);
 const {data}=await db.from('landshop_comm_contacts').select('id,customer_user_id,status')
  .or(`whatsapp_phone.eq.${n},phone.eq.${n},phone.eq.+${n},phone.eq.${local}`).limit(1).maybeSingle();
 return data as {id:string;customer_user_id:string|null;status:string}|null;
}

/**
 * Store a customer's inbound message in the inbox and raise the matching event:
 * STOP-type keywords opt the customer out of marketing on that channel (and add
 * a suppression); anything else is a reply, which pauses promotional journeys.
 */
export async function recordInbound(db:SupabaseClient,m:{channel:'whatsapp'|'sms';phone:string;text:string;providerMessageId:string;at:string}){
 const phone=normalisePhone(m.phone);
 if(!phone)return true;
 let contact=await findContactByPhone(db,phone);
 if(!contact){
  // Unknown sender: keep the conversation under a clearly labelled placeholder contact.
  const {data,error}=await db.from('landshop_comm_contacts').insert({
   email:`unknown+${phone}@landshopnigeria.com`,full_name:null,phone,whatsapp_phone:m.channel==='whatsapp'?phone:null,
   source:'inbound_'+m.channel,status:'active'
  }).select('id,customer_user_id,status').single();
  if(error&&error.code!=='23505')return false;
  contact=data as typeof contact||await findContactByPhone(db,phone);
  if(!contact)return false;
 }
 const {data:lastOut}=await db.from('landshop_comm_outbox').select('id').eq('contact_id',contact.id).eq('channel',m.channel)
  .in('status',['accepted','delivered']).order('sent_at',{ascending:false}).limit(1).maybeSingle();
 const {error:msgError}=await db.from('landshop_comm_messages').upsert({
  contact_id:contact.id,channel:m.channel,direction:'inbound',provider_message_id:m.providerMessageId,
  outbox_id:lastOut?.id||null,body:m.text,occurred_at:m.at,status:'recorded'
 },{onConflict:'channel,provider_message_id',ignoreDuplicates:true});
 if(msgError)return false;
 const optOut=isOptOutKeyword(m.text),optIn=isOptInKeyword(m.text);
 if(optOut){
  await db.from('landshop_comm_suppressions').insert({channel:m.channel,address:phone,scope:'marketing',reason:'stop_keyword',source:m.channel+'_reply'});
  await db.from('landshop_comm_consents').insert({contact_id:contact.id,channel:m.channel,purpose:'marketing',action:'withdrawn',source:m.channel+'_stop_keyword',evidence:'Customer replied with an opt-out keyword'});
 }else if(optIn){
  await db.from('landshop_comm_suppressions').update({lifted_at:new Date().toISOString()}).eq('channel',m.channel).eq('address',phone).eq('reason','stop_keyword').is('lifted_at',null);
 }
 await db.from('landshop_comm_events').insert({
  contact_id:contact.id,customer_user_id:contact.customer_user_id,event_type:optOut?'opted_out':'customer_replied',
  source_type:'comm_messages',source_id:crypto.randomUUID(),metadata:{channel:m.channel}
 });
 return true;
}
