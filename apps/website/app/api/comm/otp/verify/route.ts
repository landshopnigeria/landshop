// POST /api/comm/otp/verify {to, purpose, code, channel?} -> {ok, token}
// The token is a signed 30-minute proof the form submits with its data
// (check it with verifyOtpProof from packages/shared/otp-proof.ts).
import {NextResponse} from 'next/server';
import {timingSafeEqual} from 'node:crypto';
import {normaliseTo,hashTo,hashCode,signOtpProof,type OtpChannel} from '../../../../../../../packages/shared/otp-proof';
import {headers,PURPOSES,serviceDb,clientIp,burst,readJson} from '../_shared';
export const dynamic='force-dynamic';
export const runtime='nodejs';

export async function POST(request:Request){
 const body=await readJson(request);
 const purpose=String(body?.purpose||'form_verify'),code=String(body?.code||'').trim();
 const raw=String(body?.to||'');
 if(!PURPOSES.has(purpose)||!/^\d{6}$/.test(code))return NextResponse.json({ok:false,reason:'invalid_request'},{status:400,headers});
 const to=normaliseTo(raw,raw.includes('@')?'email':'sms');
 if(!to)return NextResponse.json({ok:false,reason:'invalid_address'},{status:400,headers});
 if(!burst('verify:'+clientIp(request),30,15*60*1000))return NextResponse.json({ok:false,reason:'too_many_requests'},{status:429,headers});
 const db=serviceDb();
 if(!process.env.LANDSHOP_OTP_PROOF_SECRET||!db)return NextResponse.json({ok:false,reason:'not_configured'},{status:503,headers});
 const {data:row}=await db.from('landshop_comm_otps').select('id,code_hash,attempts,expires_at,consumed_at,channel')
  .eq('to_hash',hashTo(to)).eq('purpose',purpose).order('created_at',{ascending:false}).limit(1).maybeSingle();
 if(!row||row.consumed_at||new Date(row.expires_at).getTime()<Date.now())return NextResponse.json({ok:false,reason:'expired'},{status:400,headers});
 if(row.attempts>=5)return NextResponse.json({ok:false,reason:'too_many_attempts'},{status:429,headers});
 const want=Buffer.from(row.code_hash,'hex'),got=Buffer.from(hashCode(row.id,code),'hex');
 const match=want.length===got.length&&timingSafeEqual(want,got);
 if(!match){
  await db.from('landshop_comm_otps').update({attempts:row.attempts+1}).eq('id',row.id);
  return NextResponse.json({ok:false,reason:'wrong_code',attempts_left:Math.max(0,4-row.attempts)},{status:400,headers});
 }
 const used=await db.from('landshop_comm_otps').update({consumed_at:new Date().toISOString()}).eq('id',row.id).is('consumed_at',null).select('id');
 if(!used.data?.length)return NextResponse.json({ok:false,reason:'expired'},{status:400,headers});
 return NextResponse.json({ok:true,token:signOtpProof({to,purpose,channel:row.channel as OtpChannel})},{headers});
}
