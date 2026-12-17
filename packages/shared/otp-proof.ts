// Server-only helpers for one-time codes and the signed proof a form submits after
// a code is verified. Token = base64url(JSON{to_hash,purpose,channel,exp}) + '.' +
// base64url(HMAC-SHA256(payload, LANDSHOP_OTP_PROOF_SECRET)). Never import in browser code.
import {createHash, createHmac, randomInt, timingSafeEqual} from 'node:crypto';

export type OtpChannel='email'|'whatsapp'|'sms';
const b64=(b:Buffer|string)=>Buffer.from(b).toString('base64url');
function secret(){
 const s=process.env.LANDSHOP_OTP_PROOF_SECRET||'';
 if(s.length<32)throw Error('LANDSHOP_OTP_PROOF_SECRET must be set (32+ characters)');
 return s;
}
/** Email lowercased; phone as E.164 with +, Nigerian 0803... becomes +234803... */
export function normaliseTo(to:string,channel?:OtpChannel):string|null{
 const v=String(to||'').trim();
 if(channel==='email'||(!channel&&v.includes('@'))){const e=v.toLowerCase();return /^[^@\s]{1,64}@[^@\s]+\.[a-z]{2,}$/.test(e)&&e.length<=254?e:null}
 let n=v.replace(/[\s().-]/g,'');
 if(n.startsWith('+'))n=n.slice(1);else if(n.startsWith('00'))n=n.slice(2);else if(/^0[789][01]\d{8}$/.test(n))n='234'+n.slice(1);
 return /^[1-9]\d{7,14}$/.test(n)?'+'+n:null;
}
export const hashTo=(to:string)=>createHmac('sha256',secret()).update('to:'+to).digest('hex');
export const hashCode=(id:string,code:string)=>createHmac('sha256',secret()).update(`code:${id}:${code}`).digest('hex');
export const hashIp=(ip:string)=>createHash('sha256').update('ip:'+ip+':'+secret().slice(0,8)).digest('hex');
export const newCode=()=>String(randomInt(0,1_000_000)).padStart(6,'0');

export function signOtpProof(p:{to:string;purpose:string;channel:OtpChannel;ttlSeconds?:number}){
 const payload=b64(JSON.stringify({to_hash:hashTo(p.to),purpose:p.purpose,channel:p.channel,exp:Math.floor(Date.now()/1000)+(p.ttlSeconds??1800)}));
 return payload+'.'+b64(createHmac('sha256',secret()).update(payload).digest());
}
export function verifyOtpProof(token:string,{to,purpose}:{to:string;purpose:string}):{ok:boolean;reason?:string;channel?:OtpChannel}{
 try{
  const [payload,sig]=String(token||'').split('.');
  if(!payload||!sig)return {ok:false,reason:'malformed'};
  const want=createHmac('sha256',secret()).update(payload).digest();
  const got=Buffer.from(sig,'base64url');
  if(got.length!==want.length||!timingSafeEqual(got,want))return {ok:false,reason:'bad_signature'};
  const p=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(typeof p.exp!=='number'||p.exp<Math.floor(Date.now()/1000))return {ok:false,reason:'expired'};
  if(p.purpose!==purpose)return {ok:false,reason:'wrong_purpose'};
  const norm=normaliseTo(to,p.channel==='email'?'email':p.channel?'sms':undefined);
  if(!norm||p.to_hash!==hashTo(norm))return {ok:false,reason:'wrong_recipient'};
  return {ok:true,channel:p.channel};
 }catch{return {ok:false,reason:'invalid'}}
}
