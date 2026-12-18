// Overview: honest totals from stored records. Empty until real activity exists.
import Link from '../../../components/IntentLink';
type Row=Record<string,any>;
const n=(v:any)=>Number(v)||0;
const pct=(a:number,b:number)=>b>0?`${Math.round(a/b*1000)/10}%`:'–';
const when=(v?:string)=>v?new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}).format(new Date(v)):'';
export default function Overview({analytics,workflows,runs,failures,channels,live}:{analytics:Row|null;workflows:Row[];runs:Row[];failures:Row[];channels:Row[];live:boolean}){
 const ch:Row[]=analytics?.by_channel||[];
 const sum=(k:string)=>ch.reduce((a,r)=>a+n(r[k]),0);
 const sent=sum('sent'),delivered=sum('delivered'),failed=sum('failed');
 const email=ch.find(r=>r.channel==='email')||{},wa=ch.find(r=>r.channel==='whatsapp')||{};
 const byStatus=(s:string)=>runs.filter(r=>r.status===s).length;
 const active=workflows.filter(w=>w.state==='active').length;
 const kpis:[string,string|number,string][]=[
  ['Active workflows',active,`${workflows.length} in total`],
  ['Customers in a journey',byStatus('running')+byStatus('waiting')+byStatus('queued'),`${byStatus('completed')} finished`],
  ['Messages sent',sent,'last 30 days, test sends excluded'],
  ['Delivered',pct(delivered,sent),`${delivered} confirmed by the provider`],
  ['Email opens (estimate)',pct(n(email.opened),n(email.sent)),'Apple Mail and others inflate opens'],
  ['WhatsApp read',pct(n(wa.read),n(wa.sent)),'from read receipts'],
  ['Clicks',sum('clicked'),'people who used a link'],
  ['Replies',n(analytics?.replies_inbound),'inbound WhatsApp, SMS and email'],
  ['Applications after a message',n(analytics?.applications_generated),`of ${n(analytics?.applications_total)} applications (14-day window)`],
  ['Unsubscribes',n(analytics?.unsubscribes),'links, STOP replies and complaints'],
  ['Failed messages',failed,'need attention'],
  ['Failed journeys',n(analytics?.failed_runs),'engine errors'],
 ];
 return <>
  <section className="ac-kpis" aria-label="Key figures">{kpis.map(([l,v,s])=><div className="ac-kpi" key={l}><small>{l}</small><b>{v}</b><span>{s}</span></div>)}</section>
  <div className="ac-grid">
   <section className="ac-card"><h2>Channels</h2><p>Each channel sends only when it is switched on and its provider account is connected.</p>
    <div className="ac-table-wrap"><table className="ac-table" style={{minWidth:0}}><thead><tr><th>Channel</th><th>Provider</th><th>Switch</th><th>Connection</th></tr></thead><tbody>
     {channels.map(c=><tr key={c.channel}><td style={{textTransform:'capitalize'}}>{c.channel}</td><td>{c.provider}</td>
      <td><span className={`ac-pill ${c.enabled?'active':'disabled'}`}>{c.enabled?'On':'Off'}</span></td>
      <td><span className={`ac-pill ${c.connection_status||'not_checked'}`}>{String(c.connection_status||'not checked').replace(/_/g,' ')}</span></td></tr>)}
    </tbody></table></div>
    <p style={{marginTop:12}}>Sending mode: <b>{live?'At least one workflow is set live':'Test only'}</b>. <Link href="/admin/automation-centre?tab=settings">Settings</Link></p>
   </section>
   <section className="ac-card"><h2>Workflows</h2><p>Draft workflows never send. Activate one to start it in test mode.</p>
    {workflows.length?<ul style={{listStyle:'none',margin:0,padding:0,display:'grid',gap:8}}>{workflows.slice(0,8).map(w=><li key={w.id} className="ac-row">
     <Link href={`/admin/automation-centre?tab=workflows&id=${w.id}`} style={{fontWeight:600,color:'#073f34'}}>{w.name}</Link><span className="ac-spacer"/><span className={`ac-pill ${w.state}`}>{w.state}</span></li>)}</ul>
     :<div className="ac-empty"><strong>No workflows yet</strong>Create one from the Workflows tab.</div>}
   </section>
   <section className="ac-card"><h2>Recent failures</h2><p>Messages a provider refused or that could not be confirmed.</p>
    {failures.length?<ul style={{listStyle:'none',margin:0,padding:0,display:'grid',gap:10}}>{failures.map(f=><li key={f.id} style={{fontSize:14}}>
     <b style={{textTransform:'capitalize'}}>{f.channel}</b> · {f.template_id} <span className="ac-pill failed">{f.status}</span><br/><small style={{color:'#5a7367'}}>{when(f.created_at)} · {String(f.last_error||'No reason recorded').slice(0,140)}</small></li>)}</ul>
     :<div className="ac-empty"><strong>No failed messages</strong>Nothing needs attention.</div>}
   </section>
  </div>
  <p style={{fontSize:13,color:'#5a7367',margin:0}}>Delivered, opened, read, clicked, replied and converted are counted separately. Email opens are an estimate because some mail apps open every message automatically; SMS has no open or read signal.</p>
 </>;
}
