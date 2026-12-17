'use client';
// Analytics from stored provider events only. Test sends are excluded.
// Delivered, opened (estimate), read, clicked, replied and converted are kept apart.
import {useEffect, useMemo, useState} from 'react';
import {productLabel, pct, db, Empty} from './ui';
import {toCsv, buildXlsx} from '../../../../../packages/shared/comm/export.mjs';

type A=Record<string,any>;
const RANGES:[string,number][]=[['Last 7 days',7],['Last 30 days',30],['Last 90 days',90],['Last 12 months',365]];
const n=(v:any)=>Number(v)||0;
const iso=(d:Date)=>d.toISOString().slice(0,10);

export default function Analytics({pending}:{pending:boolean}){
 const today=new Date();
 const [from,setFrom]=useState(iso(new Date(today.getTime()-30*86400e3)));
 const [to,setTo]=useState(iso(today));
 const [data,setData]=useState<A|null>(null);
 const [error,setError]=useState('');
 useEffect(()=>{
  if(pending)return;
  setData(null);
  const end=new Date(to+'T23:59:59+01:00'),start=new Date(from+'T00:00:00+01:00');
  db().rpc('landshop_comm_analytics',{p_from:start.toISOString(),p_to:end.toISOString()}).then(({data,error})=>{if(error)setError(error.message);else{setError('');setData(data as A)}});
 },[from,to,pending]);

 const channels:A[]=data?.by_channel||[];
 const totals=useMemo(()=>['total','sent','delivered','failed','skipped','opened','read','clicked','replied'].reduce((a,k)=>({...a,[k]:channels.reduce((s,r)=>s+n(r[k]),0)}),{} as Record<string,number>),[channels]);

 function sheets(){
  return [
   {name:'By channel',rows:channels.map(r=>({Channel:r.channel,Queued:n(r.total),Sent:n(r.sent),Delivered:n(r.delivered),'Opened (estimate)':r.channel==='email'?n(r.opened):'',Read:r.channel==='whatsapp'?n(r.read):'',Clicked:n(r.clicked),Replied:n(r.replied),Failed:n(r.failed),Skipped:n(r.skipped)}))},
   {name:'By product',rows:(data?.by_product||[]).map((r:A)=>({Product:productLabel(r.product),Queued:n(r.total),Sent:n(r.sent),Delivered:n(r.delivered),Clicked:n(r.clicked),Replied:n(r.replied),Failed:n(r.failed)}))},
   {name:'By template',rows:(data?.by_template||[]).map((r:A)=>({Template:r.template_id,Subject:r.subject||'',Queued:n(r.total),Sent:n(r.sent),Delivered:n(r.delivered),'Opened (estimate)':n(r.opened),Read:n(r.read),Clicked:n(r.clicked),Replied:n(r.replied),Failed:n(r.failed)}))},
   {name:'Daily',rows:(data?.daily||[]).map((r:A)=>({Day:r.day,Channel:r.channel,Sent:n(r.sent),Failed:n(r.failed)}))},
   {name:'Journey stages',rows:(data?.funnel||[]).map((r:A)=>({Product:productLabel(r.product),Stage:r.stage,Customers:n(r.n)}))},
   {name:'Summary',rows:[{From:from,To:to,'Applications after a message (14 days)':n(data?.applications_generated),'All applications':n(data?.applications_total),Conversions:n(data?.conversions),Unsubscribes:n(data?.unsubscribes),'Inbound replies':n(data?.replies_inbound),'Tracked browsing sessions':n(data?.tracked_sessions),'Failed journeys':n(data?.failed_runs)}]}
  ];
 }
 function save(kind:'csv'|'xlsx'){
  const name=`landshop-communication-analytics-${from}-to-${to}`;
  const blob=kind==='xlsx'?new Blob([buildXlsx(sheets()) as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
   :new Blob([sheets().map(s=>`${s.name}\r\n${toCsv(s.rows)}`).join('\r\n\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${name}.${kind}`;a.click();URL.revokeObjectURL(a.href);
 }

 if(pending)return <section className="ac-card"><Empty title="Analytics start once the database update is applied">Every figure comes from provider receipts and stored events. Nothing is estimated except email opens, which are labelled.</Empty></section>;
 const maxProduct=Math.max(1,...(data?.by_product||[]).map((r:A)=>n(r.sent)));
 const stages=['explored','engaged','started','submitted','stalled','converted'];
 const funnel:A[]=data?.funnel||[];
 const products=[...new Set(funnel.map(f=>f.product))];
 return <section style={{display:'grid',gap:16,minWidth:0}}>
  <div className="ac-card ac-row">
   <label className="ac-field" style={{flex:'0 1 170px'}}>From<input type="date" className="ac-input" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label>
   <label className="ac-field" style={{flex:'0 1 170px'}}>To<input type="date" className="ac-input" value={to} min={from} max={iso(today)} onChange={e=>setTo(e.target.value)}/></label>
   <div className="ac-row" style={{gap:6,alignSelf:'flex-end'}}>{RANGES.map(([l,d])=><button key={d} className="ac-btn small" onClick={()=>{setFrom(iso(new Date(Date.now()-d*86400e3)));setTo(iso(new Date()))}}>{l}</button>)}</div>
   <span className="ac-spacer"/>
   <div className="ac-row" style={{alignSelf:'flex-end'}}><button className="ac-btn small" onClick={()=>save('csv')} disabled={!data}>Export CSV</button><button className="ac-btn small green" onClick={()=>save('xlsx')} disabled={!data}>Export Excel</button></div>
  </div>
  {error&&<p className="ac-banner">{error}</p>}
  {!data&&!error?<p>Loading…</p>:data&&<>
   <section className="ac-kpis" aria-label="Totals">
    {([['Sent',totals.sent,`${totals.total} queued`],['Delivered',pct(totals.delivered,totals.sent),`${totals.delivered} confirmed`],['Clicked',pct(totals.clicked,totals.delivered||totals.sent),`${totals.clicked} people`],
      ['Replied',pct(totals.replied,totals.sent),`${totals.replied} replies to a message`],['Applications after a message',n(data.applications_generated),`of ${n(data.applications_total)} applications`],
      ['Conversions',n(data.conversions),'journey stage reached converted'],['Unsubscribes',n(data.unsubscribes),'all channels'],['Failed',totals.failed,'refused or unconfirmed']] as [string,any,string][]).map(([l,v,s])=><div className="ac-kpi" key={l}><small>{l}</small><b>{v}</b><span>{s}</span></div>)}
   </section>
   <div className="ac-grid">
    <section className="ac-card"><h2>By channel</h2><p>Opens are an estimate for email only. Read is WhatsApp only. SMS has neither.</p>
     {channels.length?<div className="ac-table-wrap"><table className="ac-table" style={{minWidth:520}}><thead><tr><th>Channel</th><th className="num">Sent</th><th className="num">Delivered</th><th className="num">Opened*</th><th className="num">Read</th><th className="num">Clicked</th><th className="num">Replied</th><th className="num">Failed</th></tr></thead><tbody>
      {channels.map(r=><tr key={r.channel}><td style={{textTransform:'capitalize'}}>{r.channel}</td><td className="num">{n(r.sent)}</td><td className="num">{n(r.delivered)} <small>{pct(n(r.delivered),n(r.sent))}</small></td>
       <td className="num">{r.channel==='email'?`${n(r.opened)} (${pct(n(r.opened),n(r.delivered)||n(r.sent))})`:'n/a'}</td><td className="num">{r.channel==='whatsapp'?`${n(r.read)} (${pct(n(r.read),n(r.delivered)||n(r.sent))})`:'n/a'}</td>
       <td className="num">{n(r.clicked)}</td><td className="num">{n(r.replied)}</td><td className="num">{n(r.failed)}</td></tr>)}
     </tbody></table></div>:<Empty title="No messages in this period"/>}
     <p style={{fontSize:12,marginTop:8}}>*Some mail apps open every message automatically, so email opens overstate real reading.</p>
    </section>
    <section className="ac-card"><h2>By product</h2><p>Messages sent for each product journey.</p>
     {(data.by_product||[]).length?<div className="ac-bars">{(data.by_product as A[]).map(r=><div className="ac-bar" key={r.product}><span>{productLabel(r.product)}</span><div><i style={{width:`${n(r.sent)/maxProduct*100}%`}}/></div><span>{n(r.sent)}</span></div>)}</div>:<Empty title="No product messages yet"/>}
    </section>
    <section className="ac-card"><h2>Journey stages</h2><p>Customers at each stage, from consented browsing and applications.</p>
     {products.length?<div className="ac-table-wrap"><table className="ac-table" style={{minWidth:520}}><thead><tr><th>Product</th>{stages.map(s=><th key={s} className="num">{s}</th>)}</tr></thead><tbody>
      {products.map(p=><tr key={p}><td>{productLabel(p)}</td>{stages.map(s=><td key={s} className="num">{n(funnel.find(f=>f.product===p&&f.stage===s)?.n)}</td>)}</tr>)}
     </tbody></table></div>:<Empty title="No journey stages yet">Stages fill in as people browse with consent and apply.</Empty>}
    </section>
    <section className="ac-card"><h2>Best performing templates</h2><p>Ranked by clicks and replies.</p>
     {(data.by_template||[]).length?<div className="ac-table-wrap"><table className="ac-table" style={{minWidth:520}}><thead><tr><th>Template</th><th className="num">Sent</th><th className="num">Clicked</th><th className="num">Replied</th><th className="num">Failed</th></tr></thead><tbody>
      {(data.by_template as A[]).slice(0,10).map(r=><tr key={r.template_id}><td>{r.template_id}<br/><small style={{color:'#5a7367'}}>{r.subject}</small></td><td className="num">{n(r.sent)}</td><td className="num">{n(r.clicked)}</td><td className="num">{n(r.replied)}</td><td className="num">{n(r.failed)}</td></tr>)}
     </tbody></table></div>:<Empty title="No template activity yet"/>}
    </section>
   </div>
   <p style={{fontSize:12,color:'#5a7367',margin:0}}>Applications after a message counts applications from customers who received a message in the 14 days before applying. It shows association, not proof that the message caused the application. {n(data.tracked_sessions)} consented browsing sessions in this period.</p>
  </>}
 </section>;
}
