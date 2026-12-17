import {formDefinitions} from '../../portal/lib/landshop-forms';

/** Owner request 17 Dec 2026: one customer record that joins everything a customer sends. */
export type Doc={id:string;type:string;path?:string;created_at:string};
export type CustomerRecord={
 account:{id:string;email:string|null;phone:string|null;created_at:string;last_sign_in_at:string|null;email_confirmed_at:string|null;metadata:Record<string,unknown>}|null;
 profile:{full_name:string|null;phone:string|null;kyc_status:string|null;display_username:string|null;created_at:string}|null;
 account_control:{state:string;reason:string|null;changed_at:string}|null;
 realtor:{registration_number:string|null;issuing_body:string|null}|null;
 applications:{id:string;kind:string;status:string;answers:Record<string,unknown>|null;created_at:string;documents:Doc[];events:{action:string;at:string}[]}[];
 kyc:{id:string;kind:string;status:string;metadata:Record<string,unknown>|null;created_at:string;reviewed_at:string|null;documents:Doc[];decisions:{from:string;to:string;reason:string|null;at:string}[]}[];
 payments:{id:string;reference:string;provider:string;amount_kobo:number;currency:string;purpose:string|null;purpose_reference:string|null;status:string;verified_at:string|null;created_at:string;events:{type:string;status:string;amount_kobo:number;at:string}[]}[];
 referral:{code:string|null;wallet:{available_kobo:number;pending_kobo:number;lifetime_earned_kobo:number;lifetime_paid_kobo:number}|null;
  referred_by:{id:string;name:string|null;code:string|null;at:string}|null;referees:{id:string;name:string|null;at:string}[];
  rewards:{amount_kobo:number;direction:string;status:string;description:string|null;created_at:string;approved_at:string|null}[]};
 enquiries:{id:string;topic:string|null;department:string|null;message:string;phone:string|null;status:string;created_at:string}[];
 inspections:{id:string;property:string|null;type:string|null;date:string|null;time:string|null;attendees:number|null;message:string|null;phone:string|null;whatsapp:string|null;status:string;staff_note:string|null;created_at:string}[];
 support:{id:string;number:string|null;subject:string;category:string|null;description:string|null;status:string;priority:string|null;created_at:string}[];
 newsletter:{status:string;source:string|null;since:string}|null;
 surveys:{survey:string|null;answers:Record<string,unknown>|null;created_at:string}[];
 saved_properties:{property:string|null;at:string}[];
 comments:{article:string;body:string;status:string;created_at:string}[];
 messages:{event:string;product:string|null;stage:string|null;at:string}[];
};

const labels=new Map<string,string>();
const formByKind=new Map<string,{title:string;steps:{name:string;fields:{key:string;label:string}[]}[]}>();
for(const def of Object.values(formDefinitions)){
 if(!formByKind.has(def.kind))formByKind.set(def.kind,def);
 for(const step of def.steps)for(const f of step.fields)if(!labels.has(f.key))labels.set(f.key,f.label);
}
export const humanize=(key:string)=>labels.get(key)||key.replace(/[_-]+/g,' ').replace(/\b\w/,c=>c.toUpperCase());
export const formatValue=(v:unknown):string=>{
 if(v===null||v===undefined||v==='')return '—';
 if(typeof v==='boolean')return v?'Yes':'No';
 if(Array.isArray(v))return v.map(formatValue).join(', ');
 if(typeof v==='object')return Object.entries(v as Record<string,unknown>).map(([k,x])=>humanize(k)+': '+formatValue(x)).join(' · ');
 return String(v);
};
/** The answers of one application grouped by the steps of its form, in form order; extras last. */
export function groupAnswers(kind:string,answers:Record<string,unknown>|null){
 const a=answers||{};const used=new Set<string>();const groups:{name:string;rows:[string,string][]}[]=[];
 const def=formByKind.get(kind);
 for(const step of def?.steps||[]){
  const rows:[string,string][]=[];
  for(const f of step.fields)if(f.key in a){used.add(f.key);rows.push([f.label,formatValue(a[f.key])])}
  if(rows.length)groups.push({name:step.name,rows});
 }
 const rest=Object.keys(a).filter(k=>!used.has(k)).map(k=>[humanize(k),formatValue(a[k])] as [string,string]);
 if(rest.length)groups.push({name:def?'Other details':'Answers',rows:rest});
 return {title:def?.title||kind.replaceAll('_',' '),groups};
}
export const naira=(kobo:number|null|undefined)=>kobo==null?'—':'₦'+(kobo/100).toLocaleString('en-NG',{maximumFractionDigits:2});
export const when=(iso:string|null|undefined,withTime=false)=>!iso?'—':new Date(iso).toLocaleString('en-NG',{day:'numeric',month:'short',year:'numeric',...(withTime?{hour:'numeric',minute:'2-digit'}:{}),timeZone:'Africa/Lagos'});
