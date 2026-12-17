// POST /api/comm/otp/send {channel:'sms'|'whatsapp'|'email', to, purpose}
// Sends a 6-digit code that expires in 10 minutes. Limits: 3 codes per address and
// purpose per 15 minutes, 10 per network address per hour. Refuses while the channel
// is switched off in the Automation Centre, so nothing is sent before go-live.
import {NextResponse} from 'next/server';
import {normaliseTo,hashTo,hashCode,hashIp,newCode,type OtpChannel} from '../../../../../../../packages/shared/otp-proof';
import {providers} from '../../../../../../../scripts/lib/comm-providers.mjs';
import {renderEmail} from '../../../../../../../packages/shared/comm/email-render.mjs';
import {headers,PURPOSES,serviceDb,clientIp,burst,readJson} from '../_shared';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const TTL_MS=10*60*1000;

export async function POST(request:Request){
 const body=await readJson(request);
 const channel=String(body?.channel||'') as OtpChannel,purpose=String(body?.purpose||'form_verify');
 if(!['sms','whatsapp','email'].includes(channel)||!PURPOSES.has(purpose))return NextResponse.json({ok:false,reason:'invalid_request'},{status:400,headers});
 const to=normaliseTo(String(body?.to||''),channel==='email'?'email':'sms');
 if(!to)return NextResponse.json({ok:false,reason:'invalid_address'},{status:400,headers});
 const ip=clientIp(request);
 if(!burst('ip:'+ip,10,60*60*1000)||!burst('to:'+to,3,15*60*1000))return NextResponse.json({ok:false,reason:'too_many_requests'},{status:429,headers:{...headers,'Retry-After':'900'}});
 const db=serviceDb();
 if(!process.env.LANDSHOP_OTP_PROOF_SECRET||!db)return NextResponse.json({ok:false,reason:'not_configured'},{status:503,headers});
 const {data:ch}=await db.from('landshop_comm_channels').select('enabled').eq('channel',channel).maybeSingle();
 if(ch?.enabled!==true)return NextResponse.json({ok:false,reason:'channel_off'},{status:503,headers});
 const toHash=hashTo(to),ipHash=hashIp(ip);
 const since=new Date(Date.now()-15*60*1000).toISOString();
 const [recent,fromIp]=await Promise.all([
  db.from('landshop_comm_otps').select('id',{count:'exact',head:true}).eq('to_hash',toHash).eq('purpose',purpose).gte('created_at',since),
  db.from('landshop_comm_otps').select('id',{count:'exact',head:true}).eq('ip_hash',ipHash).gte('created_at',new Date(Date.now()-3600e3).toISOString())
 ]);
 if((recent.count||0)>=3||(fromIp.count||0)>=10)return NextResponse.json({ok:false,reason:'too_many_requests'},{status:429,headers:{...headers,'Retry-After':'900'}});
 // Addresses blocked from everything (hard bounce, complaint, STOP for all) are not contacted.
 const supAddr=channel==='email'?to:to.slice(1);
 const {data:sup}=await db.from('landshop_comm_suppressions').select('id').eq('channel',channel).eq('address',supAddr).eq('scope','all').is('lifted_at',null).limit(1);
 if(sup?.length)return NextResponse.json({ok:false,reason:'address_blocked'},{status:409,headers});
 const id=crypto.randomUUID(),code=newCode();
 const ins=await db.from('landshop_comm_otps').insert({id,to_hash:toHash,purpose,channel,code_hash:hashCode(id,code),expires_at:new Date(Date.now()+TTL_MS).toISOString(),ip_hash:ipHash});
 if(ins.error)return NextResponse.json({ok:false,reason:'unavailable'},{status:503,headers});
 const text=`Your Landshop code is ${code}. It expires in 10 minutes. Never share it with anyone, including Landshop staff.`;
 let r:{status:string;error?:string};
 if(channel==='sms')r=await (providers.sms.send as any)({to,text,maxSegments:1});
 else if(channel==='whatsapp')r=await (providers.whatsapp.sendTemplate as any).call(providers.whatsapp,{to,templateName:process.env.LANDSHOP_WHATSAPP_OTP_TEMPLATE||'',language:process.env.LANDSHOP_WHATSAPP_OTP_LANGUAGE||'en',params:[code]});
 else{
  const mail=(renderEmail as any)({subject:'Your Landshop verification code',headline:'Your verification code',body:'x',email_design:{blocks:[
   {type:'heading',text:'Your verification code'},{type:'text',text:`Use this code to confirm your email address: **${code}**`},
   {type:'note',text:'The code expires in 10 minutes. Landshop will never ask you to share it. If you did not request it, you can ignore this email.'}]}},{first_name:'there'});
  r=await (providers.email.send as any)({to,subject:mail.subject,html:mail.html,text,purpose:'transactional',tag:'LandshopOtp'});
 }
 await db.from('landshop_comm_otps').update({provider_status:r.status.slice(0,40)}).eq('id',id);
 if(r.status!=='accepted')return NextResponse.json({ok:false,reason:'send_failed'},{status:502,headers});
 return NextResponse.json({ok:true,expires_in:TTL_MS/1000},{headers});
}
