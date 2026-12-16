'use client';
type Row={full_name:string|null;email:string|null;phone:string|null;username:string|null;kyc_status:string|null;created_at:string;last_sign_in_at:string|null;applications:number;submitted:number;referrals:number};
const cell=(v:unknown)=>{const s=String(v??'');return '"'+(/^\s*[=+\-@]/.test(s)?"'"+s:s).replaceAll('"','""')+'"'};
export default function CustomerExport({rows}:{rows:Row[]}){
 function download(){
  const head=['Name','Email','Phone','Username','ID check','Joined','Last sign-in','Applications (all)','Applications submitted','Referrals'];
  const body=rows.map(r=>[r.full_name,r.email,r.phone,r.username,r.kyc_status,r.created_at,r.last_sign_in_at,r.applications,r.submitted,r.referrals].map(cell).join(','));
  const url=URL.createObjectURL(new Blob(['﻿'+[head.map(cell).join(','),...body].join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='landshop-customers-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 return <button type="button" className="la-btn la-btn-orange" onClick={download} disabled={!rows.length}>Download CSV ({rows.length})</button>;
}
