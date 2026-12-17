'use client';
// Settings: channel status, quiet hours, frequency limits, the test recipient list,
// the do-not-contact list and how website products map to journeys.
// Provider keys are never entered here; they live in the server's secret store.
import {useState} from 'react';
import {productLabel, when, db, useAction, Pill, Empty} from './ui';
import {normalisePhone} from '../../../../../packages/shared/comm/sms.mjs';

type R=Record<string,any>;
const CHECK_HINT:Record<string,string>={email:'Postmark server token and a verified @landshopnigeria.com sender',whatsapp:'Meta WhatsApp Cloud API token, phone number id and app secret',sms:'Termii API key, approved sender id and webhook secret'};

export default function Settings({settings,channels,suppressions,aliases,products,pending}:{settings:R;channels:R[];suppressions:R[];aliases:R[];products:R[];pending:boolean}){
 const {run,busy,toast,say}=useAction();
 const [quiet,setQuiet]=useState({start:'20:00',end:'08:00',timezone:'Africa/Lagos',applies_to:['marketing','reminder'],...(settings.quiet_hours||{})});
 const [caps,setCaps]=useState({marketing_per_day:1,marketing_per_week:3,all_per_day:4,...(settings.frequency_caps||{})});
 const [tests,setTests]=useState<{email:string[];phone:string[]}>({email:[],phone:[],...(settings.test_recipients||{})});
 const [pause,setPause]=useState({enabled:true,days:14,...(settings.reply_pauses_marketing||{})});
 const [abandon,setAbandon]=useState(Number(settings.abandon_after_hours?.hours)||24);
 const [inactive,setInactive]=useState(Number(settings.inactive_after_days?.days)||30);
 const [newTest,setNewTest]=useState('');
 const [sup,setSup]=useState({channel:'email',address:'',scope:'marketing'});
 const [alias,setAlias]=useState({alias:'',product:'develop'});

 const saveSetting=(key:string,value:any,msg='Saved.')=>run(()=>db().from('landshop_comm_settings').update({value,updated_at:new Date().toISOString()}).eq('key',key).select('key').single(),msg);
 async function toggleChannel(c:R){
  const on=!c.enabled;
  if(on&&!confirm(`Switch ${c.channel} on? Approved rules and live workflows can then send real ${c.channel} messages to customers who allow them.`))return;
  await run(()=>db().from('landshop_comm_channels').update({enabled:on,updated_at:new Date().toISOString()}).eq('channel',c.channel).select('channel').single(),`${c.channel} switched ${on?'on':'off'}.`);
 }
 function addTest(){
  const v=newTest.trim();
  if(/@/.test(v)){const e=v.toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)){say('That email address does not look right.',true);return}setTests({...tests,email:[...new Set([...tests.email,e])]})}
  else{const p=normalisePhone(v);if(!p){say('Enter an email or a phone number such as 0803 000 0000.',true);return}setTests({...tests,phone:[...new Set([...tests.phone,p])]})}
  setNewTest('');
 }
 async function addSuppression(){
  const address=sup.channel==='email'?sup.address.trim().toLowerCase():normalisePhone(sup.address);
  if(!address){say('Enter a valid address or phone number.',true);return}
  const ok=await run(()=>db().from('landshop_comm_suppressions').insert({channel:sup.channel,address,scope:sup.scope,reason:'manual',source:'admin'}).select('id').single(),'Added to the do-not-contact list.');
  if(ok)setSup({...sup,address:''});
 }
 const lift=(s:R)=>confirm(`Allow messages to ${s.address} again? Only do this if the person asked.`)&&run(()=>db().from('landshop_comm_suppressions').update({lifted_at:new Date().toISOString()}).eq('id',s.id).select('id').single(),'Removed from the do-not-contact list.');
 const addAlias=()=>{const a=alias.alias.trim().toLowerCase();if(a.length<2){say('Enter the form name or page word.',true);return}
  run(()=>db().from('landshop_comm_product_aliases').upsert({alias:a,product:alias.product,note:'Added in the Automation Centre'}).select('alias').single(),'Mapping saved.').then(ok=>ok&&setAlias({...alias,alias:''}))};

 return <section style={{display:'grid',gap:16,minWidth:0}}>
  {toast}
  <div className="ac-card">
   <h2>Channels and providers</h2><p>Keys and tokens are stored only on the server. A channel sends only when it is switched on here and its provider check passes.</p>
   <div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Channel</th><th>Provider</th><th>Needs</th><th>Connection</th><th>Last check</th><th>Switch</th></tr></thead><tbody>
    {channels.map(c=><tr key={c.channel}><td style={{textTransform:'capitalize',fontWeight:600}}>{c.channel}</td><td>{c.provider}</td><td style={{fontSize:12,maxWidth:260}}>{CHECK_HINT[c.channel]}</td>
     <td><Pill value={c.connection_status||'not_checked'}/>{c.last_check_message&&<small style={{display:'block',color:'#5a7367'}}>{c.last_check_message}</small>}</td><td>{when(c.last_checked_at)||'Never'}</td>
     <td><button className={`ac-btn small${c.enabled?' green':''}`} onClick={()=>toggleChannel(c)} disabled={busy} aria-pressed={c.enabled}>{c.enabled?'On':'Off'}</button></td></tr>)}
   </tbody></table></div>
   <p style={{fontSize:12,color:'#5a7367',marginTop:8}}>Run “Check providers” from the outbound messages workflow on GitHub to refresh the connection column.</p>
  </div>

  {pending?<div className="ac-card"><Empty title="The other settings appear once the database update is applied"/></div>:<>
  <div className="ac-grid">
   <div className="ac-card ac-fields">
    <h2>Quiet hours</h2><p>No marketing or reminder messages in this window, in the customer's time zone. Service updates are not held.</p>
    <div className="ac-fields two">
     <label className="ac-field">From<input type="time" className="ac-input" value={quiet.start} onChange={e=>setQuiet({...quiet,start:e.target.value})}/></label>
     <label className="ac-field">Until<input type="time" className="ac-input" value={quiet.end} onChange={e=>setQuiet({...quiet,end:e.target.value})}/></label>
    </div>
    <label className="ac-field">Default time zone<select className="ac-select" value={quiet.timezone} onChange={e=>setQuiet({...quiet,timezone:e.target.value})}>
     {['Africa/Lagos','Europe/London','America/New_York','America/Toronto','Europe/Berlin','Asia/Dubai','Africa/Johannesburg'].map(z=><option key={z}>{z}</option>)}</select></label>
    <div className="ac-row">{['marketing','reminder'].map(k=><label key={k} style={{display:'flex',gap:6,alignItems:'center',fontSize:13}}><input type="checkbox" checked={quiet.applies_to.includes(k)} onChange={e=>setQuiet({...quiet,applies_to:e.target.checked?[...quiet.applies_to,k]:quiet.applies_to.filter((x:string)=>x!==k)})}/>Hold {k} messages</label>)}</div>
    <div className="ac-row end"><button className="ac-btn green" onClick={()=>saveSetting('quiet_hours',quiet)} disabled={busy}>Save quiet hours</button></div>
   </div>
   <div className="ac-card ac-fields">
    <h2>Message limits</h2><p>Per customer, across all channels and products. Extra messages wait for the next allowed time.</p>
    <div className="ac-fields two">
     <label className="ac-field">Marketing per day<input type="number" min={0} max={10} className="ac-input" value={caps.marketing_per_day} onChange={e=>setCaps({...caps,marketing_per_day:Number(e.target.value)})}/></label>
     <label className="ac-field">Marketing per week<input type="number" min={0} max={30} className="ac-input" value={caps.marketing_per_week} onChange={e=>setCaps({...caps,marketing_per_week:Number(e.target.value)})}/></label>
     <label className="ac-field">All messages per day<input type="number" min={1} max={20} className="ac-input" value={caps.all_per_day} onChange={e=>setCaps({...caps,all_per_day:Number(e.target.value)})}/></label>
    </div>
    <div className="ac-row end"><button className="ac-btn green" onClick={()=>saveSetting('frequency_caps',caps)} disabled={busy}>Save limits</button></div>
   </div>
   <div className="ac-card ac-fields">
    <h2>Follow-up timing</h2>
    <label style={{display:'flex',gap:8,alignItems:'center',fontSize:14}}><input type="checkbox" checked={pause.enabled} onChange={e=>setPause({...pause,enabled:e.target.checked})}/>When a customer replies, pause marketing to them for</label>
    <label className="ac-field">Days<input type="number" min={1} max={90} className="ac-input" value={pause.days} onChange={e=>setPause({...pause,days:Number(e.target.value)})}/></label>
    <label className="ac-field">An unfinished application counts as abandoned after (hours)<input type="number" min={1} max={720} className="ac-input" value={abandon} onChange={e=>setAbandon(Number(e.target.value))}/></label>
    <label className="ac-field">An interested customer counts as inactive after (days)<input type="number" min={3} max={365} className="ac-input" value={inactive} onChange={e=>setInactive(Number(e.target.value))}/></label>
    <div className="ac-row end"><button className="ac-btn green" disabled={busy} onClick={async()=>{await saveSetting('reply_pauses_marketing',pause,'Saved.');await saveSetting('abandon_after_hours',{hours:abandon},'Saved.');await saveSetting('inactive_after_days',{days:inactive},'Follow-up timing saved.')}}>Save timing</button></div>
   </div>
   <div className="ac-card ac-fields">
    <h2>Test recipients</h2><p>Test sends and test-mode workflows reach only these. Add your own email and phone number.</p>
    <div className="ac-row"><input className="ac-input" style={{flex:1}} placeholder="Email or phone number" value={newTest} onChange={e=>setNewTest(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addTest()} aria-label="Test recipient"/><button className="ac-btn small" onClick={addTest}>Add</button></div>
    <ul style={{listStyle:'none',padding:0,margin:0,display:'grid',gap:6}}>{[...tests.email,...tests.phone].map(v=><li key={v} className="ac-row" style={{fontSize:14}}><span>{v}</span><span className="ac-spacer"/>
     <button className="ac-btn small" onClick={()=>setTests({email:tests.email.filter(x=>x!==v),phone:tests.phone.filter(x=>x!==v)})}>Remove</button></li>)}</ul>
    {!tests.email.length&&!tests.phone.length&&<p style={{fontSize:13,color:'#5a7367',margin:0}}>The list is empty, so no test messages can be sent yet.</p>}
    <div className="ac-row end"><button className="ac-btn green" onClick={()=>saveSetting('test_recipients',tests,'Test list saved.')} disabled={busy}>Save test list</button></div>
   </div>
  </div>

  <div className="ac-card">
   <h2>Do-not-contact list</h2><p>Addresses here get no marketing (or nothing at all). Unsubscribes, STOP replies, hard bounces and spam complaints are added automatically.</p>
   <div className="ac-row" style={{marginBottom:12}}>
    <select className="ac-select" style={{width:'auto'}} value={sup.channel} onChange={e=>setSup({...sup,channel:e.target.value})} aria-label="Channel"><option value="email">Email</option><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select>
    <input className="ac-input" style={{flex:'1 1 220px'}} placeholder={sup.channel==='email'?'name@example.com':'0803 000 0000'} value={sup.address} onChange={e=>setSup({...sup,address:e.target.value})} aria-label="Address"/>
    <select className="ac-select" style={{width:'auto'}} value={sup.scope} onChange={e=>setSup({...sup,scope:e.target.value})} aria-label="Scope"><option value="marketing">No marketing</option><option value="all">No messages at all</option></select>
    <button className="ac-btn small" onClick={addSuppression} disabled={busy}>Add</button>
   </div>
   {suppressions.length?<div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Address</th><th>Channel</th><th>Blocks</th><th>Why</th><th>Added</th><th></th></tr></thead><tbody>
    {suppressions.map(s=><tr key={s.id}><td>{s.address}</td><td>{s.channel}</td><td>{s.scope==='all'?'Everything':'Marketing'}</td><td>{String(s.reason).replace(/_/g,' ')}</td><td>{when(s.created_at)}</td><td><button className="ac-btn small" onClick={()=>lift(s)} disabled={busy}>Allow again</button></td></tr>)}
   </tbody></table></div>:<Empty title="Nobody is on the list"/>}
  </div>

  <div className="ac-card">
   <h2>Products and form mapping</h2><p>How application forms, page words and enquiry topics map to a product journey. Grow's mapping waits for the owner's confirmation.</p>
   <div className="ac-row" style={{marginBottom:12}}>
    <input className="ac-input" style={{flex:'1 1 220px'}} placeholder="Form name, slug or topic, e.g. beta_mortgage" value={alias.alias} onChange={e=>setAlias({...alias,alias:e.target.value})} aria-label="Form or page word"/>
    <select className="ac-select" style={{width:'auto'}} value={alias.product} onChange={e=>setAlias({...alias,product:e.target.value})} aria-label="Product">{products.map(p=><option key={p.key} value={p.key}>{p.label}</option>)}</select>
    <button className="ac-btn small" onClick={addAlias} disabled={busy}>Save mapping</button>
   </div>
   {aliases.length?<div className="ac-table-wrap"><table className="ac-table" style={{minWidth:420}}><thead><tr><th>Form, slug or topic</th><th>Product</th><th>Note</th></tr></thead><tbody>
    {aliases.map(a=><tr key={a.alias}><td><code>{a.alias}</code></td><td>{productLabel(a.product)}</td><td style={{fontSize:12}}>{a.note||''}</td></tr>)}
   </tbody></table></div>:<Empty title="No mappings yet"/>}
  </div>
  </>}
 </section>;
}
