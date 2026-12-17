'use client';
import {useMemo,useState} from 'react';
import {adminBrowserClient} from '../../../lib/admin-browser';
import {toCsv,toXlsx,type Cell} from '../../../lib/xlsx';
import Unavailable from '../platform/Unavailable';
import {label} from '../platform/format';
/**
 * Export centre. Data is read with the signed-in staff member's own permissions (RLS and
 * SECURITY DEFINER read models), so an export can never contain more than the person may see.
 * Sensitive columns are offered only with the exports.sensitive permission.
 */
type Col={key:string;label:string;sensitive?:boolean;money?:boolean};
type Filters={search:string;status:string;from:string;to:string};
type Dataset={key:string;label:string;cols:Col[];statuses?:string[];load:(f:Filters)=>Promise<Record<string,unknown>[]>};
const db=()=>adminBrowserClient();
async function pages(fn:(offset:number)=>Promise<Record<string,unknown>[]>,max=20000){const out:Record<string,unknown>[]=[];for(let o=0;o<max;o+=500){const rows=await fn(o);out.push(...rows);if(rows.length<500)break}return out}
const range=<T extends {gte:(c:string,v:string)=>T;lt:(c:string,v:string)=>T}>(q:T,col:string,f:Filters)=>{let x=q;if(f.from)x=x.gte(col,f.from);if(f.to)x=x.lt(col,new Date(new Date(f.to).getTime()+864e5).toISOString().slice(0,10));return x};
const must=<T,>(r:{data:T|null;error:{message:string}|null})=>{if(r.error)throw Error(r.error.message);return r.data as T};
const DATASETS:Dataset[]=[
 {key:'customers',label:'Customers',statuses:['approved','pending','rejected','not_started'],cols:[{key:'code',label:'Referral code'},{key:'customer_ref',label:'Customer ID'},{key:'legacy_code',label:'Previous code'},{key:'name',label:'Full name'},{key:'email',label:'Email',sensitive:true},{key:'phone',label:'Phone',sensitive:true},{key:'state',label:'State'},{key:'lga',label:'LGA'},{key:'kyc',label:'KYC status'},{key:'email_verified',label:'Email verified'},{key:'applications',label:'Applications'},{key:'latest_application',label:'Latest application status'},{key:'invested_kobo',label:'Invested (₦)',money:true},{key:'direct_referrals',label:'Direct referrals'},{key:'account_state',label:'Account state'},{key:'joined_at',label:'Joined'},{key:'last_login',label:'Last sign-in'}],
  load:f=>pages(async o=>must(await db().rpc('landshop_admin_customer_search',{p_search:f.search,p_kyc:f.status||null,p_from:f.from||null,p_to:f.to||null,p_limit:500,p_offset:o}) as never as {data:{rows:Record<string,unknown>[]}|null;error:{message:string}|null}).rows)},
 {key:'applications',label:'Applications',statuses:['submitted','review','info_required','approved','rejected','cancelled','completed'],cols:[{key:'reference',label:'Reference'},{key:'kind',label:'Product'},{key:'status',label:'Status'},{key:'customer',label:'Customer'},{key:'code',label:'Referral code'},{key:'reviewer',label:'Assigned reviewer'},{key:'created_at',label:'Submitted'},{key:'updated_at',label:'Last updated'}],
  load:async f=>(await pages(async o=>must(await db().rpc('landshop_admin_application_queue',{p_status:f.status||null,p_search:f.search,p_limit:500,p_offset:o}) as never as {data:{rows:Record<string,unknown>[]}|null;error:{message:string}|null}).rows)).filter(r=>(!f.from||String(r.created_at)>=f.from)&&(!f.to||String(r.created_at).slice(0,10)<=f.to))},
 {key:'investments',label:'Investments',statuses:['pending','active','completed','defaulted','cancelled'],cols:[{key:'reference',label:'Reference'},{key:'name',label:'Investment'},{key:'category',label:'Category'},{key:'customer_id',label:'Customer account ID',sensitive:true},{key:'start_date',label:'Start date'},{key:'principal_kobo',label:'Amount (₦)',money:true},{key:'payment_plan',label:'Payment plan'},{key:'status',label:'Status'},{key:'created_at',label:'Recorded'}],
  load:f=>pages(async o=>{let q=db().from('investments').select('reference,name,category,customer_id,start_date,principal_kobo,payment_plan,status,created_at').order('created_at').range(o,o+499);if(f.status)q=q.eq('status',f.status);if(f.search)q=q.or('reference.ilike.%'+f.search.replace(/[,()%]/g,'')+'%,name.ilike.%'+f.search.replace(/[,()%]/g,'')+'%');return must(await range(q,'start_date',f))})},
 {key:'payments',label:'Investment payments',statuses:['recorded','reversed'],cols:[{key:'reference',label:'Payment reference'},{key:'investment',label:'Investment'},{key:'amount_kobo',label:'Amount (₦)',money:true},{key:'paid_at',label:'Paid on'},{key:'method',label:'Method'},{key:'reversed_at',label:'Reversed on'},{key:'reversal_reason',label:'Reversal reason'},{key:'note',label:'Note'}],
  load:f=>pages(async o=>{let q=db().from('investment_payments').select('reference,amount_kobo,paid_at,method,reversed_at,reversal_reason,note,investments(reference)').order('paid_at').range(o,o+499);if(f.status==='reversed')q=q.not('reversed_at','is',null);if(f.status==='recorded')q=q.is('reversed_at',null);if(f.search)q=q.ilike('reference','%'+f.search+'%');
   return (must(await range(q,'paid_at',f)) as Record<string,unknown>[]).map(r=>({...r,investment:(r.investments as {reference?:string}|null)?.reference}))})},
 {key:'referrals',label:'Referral network',statuses:['active','reserved','suspended','vacant'],cols:[{key:'code',label:'Code'},{key:'customer_ref',label:'Customer ID'},{key:'legacy_code',label:'Previous code'},{key:'kind',label:'Type'},{key:'upline',label:'Upline code'},{key:'status',label:'Status'},{key:'issued_at',label:'Issued'}],
  load:f=>pages(async o=>{let q=db().from('referral_accounts').select('number,code,customer_ref,legacy_code,kind,parent_number,status,issued_at').order('number').range(o,o+499);if(f.status)q=q.eq('status',f.status);if(f.search)q=q.or('code.ilike.%'+f.search.replace(/[,()%]/g,'')+'%,customer_ref.ilike.%'+f.search.replace(/[,()%]/g,'')+'%');
   return (must(await range(q,'issued_at',f)) as Record<string,unknown>[]).map(r=>({...r,upline:r.parent_number?'LSP'+String(r.parent_number).padStart(2,'0'):''}))})},
 {key:'rewards',label:'Referral rewards',statuses:['pending','approved','paid','rejected'],cols:[{key:'created_at',label:'Date'},{key:'user_id',label:'Earner account ID',sensitive:true},{key:'description',label:'Description'},{key:'amount_kobo',label:'Amount (₦)',money:true},{key:'status',label:'Status'},{key:'approved_at',label:'Approved on'},{key:'decision_note',label:'Decision note'}],
  load:f=>pages(async o=>{let q=db().from('referral_reward_events').select('created_at,user_id,description,amount_kobo,status,approved_at,decision_note').eq('direction','credit').order('created_at').range(o,o+499);if(f.status)q=q.eq('status',f.status);return must(await range(q,'created_at',f))})}
];
const fmt=(c:Col,v:unknown):Cell=>c.money?Math.round(Number(v||0))/100:typeof v==='boolean'?(v?'Yes':'No'):v==null?'':typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)?new Date(v).toLocaleString('en-NG',{timeZone:'Africa/Lagos'}):typeof v==='number'?v:String(v);
const save=(blob:Blob,name:string)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
export default function ExportDesk({ready,error,can}:{ready:boolean;error:string;can:{run:boolean;sensitive:boolean}}){
 const [ds,setDs]=useState(DATASETS[0].key),[f,setF]=useState<Filters>({search:'',status:'',from:'',to:''});
 const set=DATASETS.find(d=>d.key===ds)!;
 const allowed=useMemo(()=>set.cols.filter(c=>!c.sensitive||can.sensitive),[set,can.sensitive]);
 const [chosen,setChosen]=useState<Record<string,boolean>>({}),[busy,setBusy]=useState(''),[msg,setMsg]=useState<{ok:boolean;t:string}|null>(null),[preview,setPreview]=useState<Record<string,unknown>[]|null>(null);
 if(!ready)return <Unavailable what="The export centre" error={error}/>;
 if(!can.run)return <div className="la-card"><p className="la-note">Exports need the “run exports” permission. Ask an owner to grant it under Permissions.</p></div>;
 const cols=allowed.filter(c=>chosen[ds+c.key]!==false);
 const run=async(format:'xlsx'|'csv'|'pdf'|'preview')=>{setBusy(format);setMsg(null);
  try{const rows=await set.load({...f,search:f.search.trim().slice(0,120)});
   if(format==='preview'){setPreview(rows.slice(0,20));setMsg({ok:true,t:rows.length+' rows match. Showing the first 20.'});return}
   const sensitive=cols.some(c=>c.sensitive);
   const {error:logErr}=await db().rpc('landshop_admin_log_export',{p_dataset:ds,p_format:format,p_rows:rows.length,p_sensitive:sensitive,p_filters:{...f,columns:cols.map(c=>c.key)}});
   if(logErr)throw Error(logErr.message);
   const headers=cols.map(c=>c.label),body=rows.map(r=>cols.map(c=>fmt(c,r[c.key])));
   const stamp=new Date().toISOString().slice(0,10),name='landshop-'+ds+'-'+stamp;
   if(format==='xlsx')save(toXlsx(headers,body,set.label),name+'.xlsx');
   else if(format==='csv')save(new Blob([toCsv(headers,body)],{type:'text/csv;charset=utf-8'}),name+'.csv');
   else{const w=window.open('','_blank');if(!w)throw Error('Allow pop-ups for this site to create the PDF.');
    const e=(s:Cell)=>String(s??'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]!));
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+e(name)+'</title><style>body{font:11px Arial,sans-serif;color:#1d2925;margin:24px}h1{font-size:16px;color:#073f34;margin:0}p{color:#5f7268;margin:4px 0 14px}table{border-collapse:collapse;width:100%}th{background:#073f34;color:#fff;text-align:left}th,td{padding:5px 6px;border-bottom:1px solid #dfe8e3;vertical-align:top}tr:nth-child(even) td{background:#f4f8f6}@page{size:landscape;margin:12mm}</style></head><body><h1>Landshop Nigeria · '+e(set.label)+'</h1><p>'+rows.length+' records · exported '+e(new Date().toLocaleString('en-NG',{timeZone:'Africa/Lagos'}))+(sensitive?' · contains personal data, handle confidentially':'')+'</p><table><thead><tr>'+headers.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map(v=>'<td>'+e(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table><script>window.onload=()=>window.print()</script></body></html>');w.document.close()}
   setMsg({ok:true,t:rows.length+' rows exported and logged.'});
  }catch(e){setMsg({ok:false,t:e instanceof Error?(/Permission required: exports.sensitive/.test(e.message)?'This export includes personal data columns that need the “export sensitive data” permission.':e.message):'The export failed.'})}finally{setBusy('')}};
 return <div className="la-grid-2">
  <section className="la-card"><div className="la-card-head"><h2>1. What to export</h2></div>
   <nav className="la-chips">{DATASETS.map(d=><button key={d.key} type="button" aria-pressed={ds===d.key} onClick={()=>{setDs(d.key);setF({...f,status:''});setPreview(null);setMsg(null)}}>{d.label}</button>)}</nav>
   <div className="pf-form pf-form-2">
    <label>Search<input type="search" value={f.search} maxLength={120} onChange={e=>setF({...f,search:e.target.value})} placeholder="Name, code or reference"/></label>
    <label>Status<select value={f.status} onChange={e=>setF({...f,status:e.target.value})}><option value="">Any</option>{(set.statuses||[]).map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
    <label>From<input type="date" value={f.from} onChange={e=>setF({...f,from:e.target.value})}/></label>
    <label>To<input type="date" value={f.to} onChange={e=>setF({...f,to:e.target.value})}/></label>
   </div></section>
  <section className="la-card"><div className="la-card-head"><h2>2. Columns</h2></div>
   <div className="pf-cols">{allowed.map(c=><label key={c.key} className="pf-check"><input type="checkbox" checked={chosen[ds+c.key]!==false} onChange={e=>setChosen({...chosen,[ds+c.key]:e.target.checked})}/>{c.label}{c.sensitive&&<small> (personal)</small>}</label>)}</div>
   {!can.sensitive&&set.cols.some(c=>c.sensitive)&&<p className="la-note">Email, phone and account ID columns are hidden: they need the “export sensitive data” permission.</p>}</section>
  <section className="la-card la-span-2"><div className="la-card-head"><h2>3. Download</h2></div>
   <div className="pf-actions">
    <button type="button" className="la-btn la-btn-ghost" disabled={!!busy} onClick={()=>run('preview')}>{busy==='preview'?'Checking…':'Preview'}</button>
    <button type="button" className="la-btn la-btn-orange" disabled={!!busy||!cols.length} onClick={()=>run('xlsx')}>{busy==='xlsx'?'Preparing…':'Excel (.xlsx)'}</button>
    <button type="button" className="la-btn la-btn-green" disabled={!!busy||!cols.length} onClick={()=>run('csv')}>{busy==='csv'?'Preparing…':'CSV'}</button>
    <button type="button" className="la-btn la-btn-ghost" disabled={!!busy||!cols.length} onClick={()=>run('pdf')}>{busy==='pdf'?'Preparing…':'PDF (print)'}</button></div>
   {msg&&<p className={msg.ok?'la-notice':'la-alert'} role="status">{msg.t}</p>}
   {preview&&preview.length>0&&<div className="la-table-wrap"><table className="la-table"><thead><tr>{cols.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{preview.map((r,i)=><tr key={i}>{cols.map(c=><td key={c.key}>{String(fmt(c,r[c.key])??'')}</td>)}</tr>)}</tbody></table></div>}
  </section>
 </div>;
}
