'use client';
// Campaigns: one message to a chosen group of customers, scheduled and consent-checked.
// The audience preview shows counts only. Test campaigns reach only the test list.
import {useEffect, useMemo, useState} from 'react';
import {PRODUCTS, productLabel, when, db, useAction, Pill, Empty} from './ui';

type C=Record<string,any>;
const STAGES:[string,string][]=[['explored','Looked around'],['engaged','Engaged (clicked, used a calculator)'],['started','Started an application'],['submitted','Submitted'],['stalled','Went quiet'],['converted','Became a customer']];
const blank={name:'',template_id:'',channels:['email'],purpose:'marketing',mode:'test',when:'',
 audience:{products:[] as string[],stages:[] as string[],min_score:0,active_within_days:'' as string|number,exclude_recent_days:3,include_without_interest:false}};

export default function Campaigns({campaigns,templates,pending}:{campaigns:C[];templates:C[];pending:boolean}){
 const {run,busy,toast,say}=useAction();
 const [f,setF]=useState(blank);
 const [count,setCount]=useState<C|null>(null);
 const [counting,setCounting]=useState(false);
 const tpl=templates.find(t=>t.id===f.template_id);
 const audience=useMemo(()=>({...f.audience,active_within_days:f.audience.active_within_days===''?null:Number(f.audience.active_within_days)}),[f.audience]);

 useEffect(()=>{
  if(pending)return;
  setCounting(true);
  const t=setTimeout(()=>{db().rpc('landshop_comm_campaign_audience',{p_audience:audience,p_purpose:f.purpose}).then(({data,error})=>{setCounting(false);setCount(error?null:data as C)})},400);
  return()=>clearTimeout(t);
 },[JSON.stringify(audience),f.purpose,pending]);

 const toggle=(list:string[],v:string)=>list.includes(v)?list.filter(x=>x!==v):[...list,v];
 const setA=(p:Partial<typeof f.audience>)=>setF({...f,audience:{...f.audience,...p}});

 async function create(launch:boolean){
  if(f.name.trim().length<3){say('Give the campaign a name.',true);return}
  if(!f.template_id){say('Choose a template.',true);return}
  if(f.mode==='live'&&tpl?.state!=='approved'){say('Live campaigns need an approved template.',true);return}
  if(launch&&f.mode==='live'&&!confirm(`Send "${f.name}" to about ${count?.total??0} real customers${f.when?' at '+new Date(f.when).toLocaleString():' now'}? Only people who allow it and are not on the do-not-contact list receive it.`))return;
  const row={name:f.name.trim(),template_id:f.template_id,channels:f.channels,purpose:f.purpose,mode:f.mode,audience};
  const created:any=await run(()=>db().from('landshop_comm_campaigns').insert(row).select('id').single(),launch?'Campaign created.':'Draft saved.',{refresh:!launch});
  if(created?.id&&launch)await launchIt(created.id);
  if(created?.id)setF(blank);
 }
 const launchIt=(id:string)=>run(()=>db().rpc('landshop_comm_campaign_launch',{p_campaign:id,p_when:f.when?new Date(f.when).toISOString():new Date().toISOString()}),'Campaign queued. Messages go out from the scheduled time, within quiet hours and limits.');
 const cancel=(id:string)=>confirm('Cancel this campaign? Messages not yet sent are stopped.')&&run(()=>db().rpc('landshop_comm_campaign_cancel',{p_campaign:id}),'Campaign cancelled.');

 if(pending)return <section className="ac-card"><Empty title="Campaigns start working once the database update is applied">Send one message to a group, such as everyone who looked at Grow in the last 30 days and allows marketing.</Empty></section>;
 return <section style={{display:'grid',gap:16,minWidth:0}}>
  {toast}
  <div className="ac-split wide-right" style={{alignItems:'start'}}>
   <div className="ac-card ac-fields">
    <h2>New campaign</h2>
    <label className="ac-field">Name<input className="ac-input" value={f.name} maxLength={120} placeholder="e.g. Grow open day invitation" onChange={e=>setF({...f,name:e.target.value})}/></label>
    <div className="ac-fields two">
     <label className="ac-field">Template<select className="ac-select" value={f.template_id} onChange={e=>setF({...f,template_id:e.target.value})}><option value="">Choose</option>
      {templates.filter(t=>t.state!=='archived').map(t=><option key={t.id} value={t.id}>{t.id} · {t.subject}{t.state!=='approved'?' (not approved)':''}</option>)}</select></label>
     <label className="ac-field">Kind<select className="ac-select" value={f.purpose} onChange={e=>setF({...f,purpose:e.target.value})}><option value="marketing">Marketing (only people who allow it)</option><option value="transactional">Service notice to existing customers</option></select></label>
    </div>
    <fieldset className="ac-field" style={{border:0,padding:0,margin:0}}><legend>Channels</legend><div className="ac-row">{['email','whatsapp','sms'].map(ch=><label key={ch} style={{display:'flex',gap:6,alignItems:'center',fontWeight:500}}>
     <input type="checkbox" checked={f.channels.includes(ch)} onChange={()=>setF({...f,channels:toggle(f.channels,ch).length?toggle(f.channels,ch):f.channels})}/>{ch==='sms'?'SMS':ch==='whatsapp'?'WhatsApp':'Email'}</label>)}</div></fieldset>
    <h3 style={{marginBottom:0}}>Who receives it</h3>
    <fieldset className="ac-field" style={{border:0,padding:0,margin:0}}><legend>Interested in</legend><div className="ac-row" style={{gap:6}}>{PRODUCTS.map(([k,l])=><button type="button" key={k} className={`ac-btn small${f.audience.products.includes(k)?' deep':''}`} aria-pressed={f.audience.products.includes(k)} onClick={()=>setA({products:toggle(f.audience.products,k)})}>{l}</button>)}</div><small>None selected means any product.</small></fieldset>
    <fieldset className="ac-field" style={{border:0,padding:0,margin:0}}><legend>Journey stage</legend><div className="ac-row" style={{gap:6}}>{STAGES.map(([k,l])=><button type="button" key={k} className={`ac-btn small${f.audience.stages.includes(k)?' deep':''}`} aria-pressed={f.audience.stages.includes(k)} onClick={()=>setA({stages:toggle(f.audience.stages,k)})}>{l}</button>)}</div></fieldset>
    <div className="ac-fields two">
     <label className="ac-field">Minimum interest score (0 to 100)<input type="number" min={0} max={100} className="ac-input" value={f.audience.min_score} onChange={e=>setA({min_score:Number(e.target.value)})}/></label>
     <label className="ac-field">Active in the last (days)<input type="number" min={1} max={365} className="ac-input" placeholder="Any time" value={f.audience.active_within_days} onChange={e=>setA({active_within_days:e.target.value})}/></label>
     <label className="ac-field">Skip people sent marketing in the last (days)<input type="number" min={0} max={60} className="ac-input" value={f.audience.exclude_recent_days} onChange={e=>setA({exclude_recent_days:Number(e.target.value)})}/></label>
    </div>
    <label style={{display:'flex',gap:8,alignItems:'center',fontSize:13}}><input type="checkbox" checked={f.audience.include_without_interest} onChange={e=>setA({include_without_interest:e.target.checked})}/>Also include contacts with no tracked interest (only when no product or stage is chosen)</label>
    <div className="ac-fields two">
     <label className="ac-field">Mode<select className="ac-select" value={f.mode} onChange={e=>setF({...f,mode:e.target.value})}><option value="test">Test: only my test recipients</option><option value="live">Live: real customers</option></select></label>
     <label className="ac-field">Send at<input type="datetime-local" className="ac-input" value={f.when} onChange={e=>setF({...f,when:e.target.value})}/><small>Empty means as soon as possible.</small></label>
    </div>
    <div className="ac-row end"><button className="ac-btn" onClick={()=>create(false)} disabled={busy}>Save draft</button><button className="ac-btn primary" onClick={()=>create(true)} disabled={busy}>{f.mode==='live'?'Schedule live campaign':'Send test campaign'}</button></div>
   </div>
   <div className="ac-card" style={{position:'sticky',top:64}}>
    <h2>Audience</h2><p>Counts only. Updates as you choose.</p>
    {counting&&!count?<p>Counting…</p>:count?<>
     <div className="ac-kpis" style={{gridTemplateColumns:'repeat(2,minmax(0,1fr))'}}>
      {[['People',count.total],['Email reachable',count.email],['WhatsApp reachable',count.whatsapp],['SMS reachable',count.sms]].map(([l,v])=><div key={l as string} className="ac-kpi"><small>{l}</small><b>{v??0}</b></div>)}
     </div>
     {Object.keys(count.by_product||{}).length>0&&<div className="ac-bars" style={{marginTop:12}}>{Object.entries(count.by_product as Record<string,number>).map(([p,n])=><div className="ac-bar" key={p}><span>{productLabel(p==='none'?null:p)}</span><div><i style={{width:`${n/Math.max(1,count.total)*100}%`}}/></div><span>{n}</span></div>)}</div>}
     <p style={{fontSize:12,color:'#5a7367',marginTop:10}}>Reachable means opted in for that channel and not on the do-not-contact list. Quiet hours and message limits still apply when it sends.</p>
    </>:<p style={{fontSize:13,color:'#5a7367'}}>Could not count the audience.</p>}
   </div>
  </div>
  <div className="ac-card">
   <h2>Campaigns</h2>
   {campaigns.length?<div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Name</th><th>Template</th><th>Mode</th><th>Status</th><th>Send at</th><th className="num">Queued</th><th className="num">Accepted</th><th className="num">Failed</th><th></th></tr></thead><tbody>
    {campaigns.map(c=><tr key={c.id}><td>{c.name}<br/><small style={{color:'#5a7367'}}>{(c.channels||[]).join(', ')} · {c.purpose}</small></td><td>{c.template_id}</td><td><Pill value={c.mode==='test'?'test':'active'} label={c.mode}/></td><td><Pill value={c.state==='sent'?'delivered':c.state==='cancelled'?'cancelled':c.state==='draft'?'draft':'queued'} label={c.state}/></td>
     <td>{when(c.scheduled_at)}</td><td className="num">{c.counts?.queued??''}</td><td className="num">{c.counts?.accepted??''}</td><td className="num">{c.counts?.failed??''}</td>
     <td><div className="ac-row">{c.state==='draft'&&<button className="ac-btn small primary" onClick={()=>launchIt(c.id)} disabled={busy}>Launch</button>}{['draft','scheduled','sending'].includes(c.state)&&<button className="ac-btn small danger" onClick={()=>cancel(c.id)} disabled={busy}>Cancel</button>}</div></td></tr>)}
   </tbody></table></div>:<Empty title="No campaigns yet">Create one above. Start in test mode to see it arrive on your own phone or inbox.</Empty>}
  </div>
 </section>;
}
