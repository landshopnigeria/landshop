'use client';
// Template library: one template holds the email, WhatsApp and SMS versions of a
// message. The email preview uses the same renderer the sender uses, so what you
// see is what the customer receives. Test sends go only to the owner's test list.
import {useEffect, useMemo, useState} from 'react';
import {useRouter} from 'next/navigation';
import {renderEmail, renderShortText, designFromTemplate, DEFAULT_THEME} from '../../../../../packages/shared/comm/email-render.mjs';
import {TEMPLATE_VARIABLES, sampleValues, variableIssues} from '../../../../../packages/shared/comm/variables.mjs';
import {smsSegments} from '../../../../../packages/shared/comm/sms.mjs';
import {PRODUCTS, productLabel, db, useAction, Pill, Empty, when} from './ui';

type T=Record<string,any>;
type Block={type:string;[k:string]:any};
const BLOCKS:[string,string][]=[['heading','Heading'],['text','Paragraph'],['button','Button'],['image','Image'],['note','Highlight box'],['divider','Divider'],['spacer','Space']];
const STATES=['draft','approved','suspended','archived'];
const THEME_COLORS:[string,string][]=[['background','Page'],['card','Card'],['heading','Headings'],['text','Text'],['accent','Buttons and accents'],['primary','Highlights']];

export default function TemplateLibrary({templates,selected,pending,testRecipients}:{templates:T[];selected:string|null;pending:boolean;testRecipients:{email?:string[];phone?:string[]}}){
 const router=useRouter();
 const {run,busy,toast,say}=useAction();
 const [q,setQ]=useState('');const [fState,setFState]=useState('');const [fProduct,setFProduct]=useState('');const [fChannel,setFChannel]=useState('');
 const list=templates.filter(t=>(!q||`${t.id} ${t.subject} ${t.headline}`.toLowerCase().includes(q.toLowerCase()))&&(!fState||t.state===fState)
  &&(!fProduct||t.product===fProduct)&&(!fChannel||(t.channels||['email','whatsapp','sms']).includes(fChannel)));
 const current=templates.find(t=>t.id===selected)||null;
 const [newId,setNewId]=useState('');

 async function create(copyFrom?:T){
  const id=(copyFrom?`${copyFrom.id}-copy`:newId.trim()).slice(0,31);
  if(!/^[A-Za-z][A-Za-z0-9_-]{1,30}$/.test(id)){say('Template code: letters, numbers, - or _, starting with a letter (e.g. G08).',true);return}
  const base=copyFrom||{subject:'New Landshop message',headline:'A note from Landshop',body:'Dear {{first_name}},\n\nWrite your message here.',whatsapp:'',sms:''};
  const row={id,subject:base.subject,headline:base.headline,body:base.body,whatsapp:base.whatsapp||'',sms:base.sms||'',state:'draft',
   preview_text:base.preview_text||null,email_design:base.email_design||{},product:base.product||null,category:base.category||'transactional',
   channels:base.channels||['email','whatsapp','sms'],change_note:copyFrom?`Copied from ${copyFrom.id}`:'Created in the Automation Centre'};
  const ok=await run(()=>db().from('landshop_comm_templates').insert(row).select('id').single(),copyFrom?'Template duplicated.':'Template created.',{refresh:false});
  if(ok){setNewId('');router.push(`/admin/automation-centre?tab=templates&id=${encodeURIComponent(id)}`);router.refresh()}
 }

 return <div className="ac-split">
  {toast}
  <aside className="ac-card" aria-label="Templates">
   <h2>Templates</h2>
   <div className="ac-fields" style={{margin:'8px 0 12px'}}>
    <input className="ac-input" type="search" placeholder="Search code or subject" value={q} onChange={e=>setQ(e.target.value)} aria-label="Search templates"/>
    <div className="ac-fields two">
     <select className="ac-select" value={fState} onChange={e=>setFState(e.target.value)} aria-label="Status"><option value="">Any status</option>{STATES.map(s=><option key={s}>{s}</option>)}</select>
     <select className="ac-select" value={fChannel} onChange={e=>setFChannel(e.target.value)} aria-label="Channel"><option value="">Any channel</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option></select>
    </div>
    <select className="ac-select" value={fProduct} onChange={e=>setFProduct(e.target.value)} aria-label="Product"><option value="">Any product</option>{PRODUCTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
    <div className="ac-row"><input className="ac-input" style={{flex:1,minWidth:0}} placeholder="New code, e.g. G08" value={newId} onChange={e=>setNewId(e.target.value)} aria-label="New template code"/>
     <button className="ac-btn green small" onClick={()=>create()} disabled={busy}>Create</button></div>
   </div>
   <p style={{fontSize:12,color:'#5a7367',margin:'0 0 8px'}}>{list.length} of {templates.length}</p>
   <div className="ac-list">{list.map(t=><button key={t.id} aria-current={t.id===current?.id} onClick={()=>router.push(`/admin/automation-centre?tab=templates&id=${encodeURIComponent(t.id)}`)}>
    <b>{t.id} · {t.subject}</b><span><Pill value={t.state}/> {t.product?productLabel(t.product):''} {t.category==='marketing'?'· marketing':''}</span></button>)}</div>
  </aside>
  {current?<Editor key={current.id+current.edited_at} t={current} pending={pending} testRecipients={testRecipients} onDuplicate={()=>create(current)}/>
   :<section className="ac-card"><Empty title="Choose a template">Pick one on the left, or create a new one. Every template has email, WhatsApp and SMS versions.</Empty></section>}
 </div>;
}

function Editor({t,pending,testRecipients,onDuplicate}:{t:T;pending:boolean;testRecipients:{email?:string[];phone?:string[]};onDuplicate:()=>void}){
 const {run,busy,toast,say}=useAction();
 const initialDesign=t.email_design?.blocks?.length?t.email_design:designFromTemplate(t);
 const [f,setF]=useState({subject:t.subject||'',headline:t.headline||'',body:t.body||'',preview_text:t.preview_text||'',whatsapp:t.whatsapp||'',sms:t.sms||'',
  product:t.product||'',category:t.category||'transactional',channels:(t.channels||['email','whatsapp','sms']) as string[],
  whatsapp_template_name:t.whatsapp_template_name||'',whatsapp_language:t.whatsapp_language||'en',whatsapp_approval:t.whatsapp_approval||'not_submitted',change_note:''});
 const [design,setDesign]=useState<{theme:any;logo:any;blocks:Block[];footer:any}>(()=>({theme:{},logo:{},footer:{},...initialDesign}));
 const [view,setView]=useState<'email'|'whatsapp'|'sms'>('email');
 const [device,setDevice]=useState<'desktop'|'tablet'|'mobile'>('desktop');
 const [dirty,setDirty]=useState(false);
 const [dragIx,setDragIx]=useState<number|null>(null);
 const [overIx,setOverIx]=useState<number|null>(null);
 const [testTo,setTestTo]=useState('');
 const [versions,setVersions]=useState<any[]|null>(null);
 const set=(p:Partial<typeof f>)=>{setF({...f,...p});setDirty(true)};
 const setBlocks=(blocks:Block[])=>{setDesign({...design,blocks});setDirty(true)};
 useEffect(()=>{if(!dirty)return;const h=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h)},[dirty]);

 const draft={...t,...f,email_design:design};
 const samples=useMemo(()=>sampleValues(),[]);
 const preview=useMemo(()=>{try{return {ok:true,...renderEmail(draft,samples,{purpose:f.category==='marketing'?'marketing':'transactional'})}}catch(e:any){return {ok:false,error:String(e.message||e)}}},[JSON.stringify(draft),samples]);
 const short=(ch:'whatsapp'|'sms')=>{try{return renderShortText(draft,ch,samples)}catch(e:any){return `Problem: ${e.message}`}};
 const seg=smsSegments(short('sms'));
 const problems=[...new Set([f.subject,f.headline,f.preview_text,f.whatsapp,f.sms,...design.blocks.map(b=>`${b.text||''} ${b.label||''} ${b.url||''}`)].flatMap(s=>variableIssues(s)))];

 async function save(state?:string){
  if(f.subject.trim().length<3||f.headline.trim().length<3){say('Subject and headline need at least 3 characters.',true);return}
  if(problems.length){say(problems[0],true);return}
  if(f.channels.includes('sms')&&seg.segments>6){say('The SMS is too long (more than 6 parts).',true);return}
  const body=design.blocks.filter(b=>b.type==='text').map(b=>b.text).join('\n\n')||f.body;
  const row={subject:f.subject.trim(),headline:f.headline.trim(),body:body.slice(0,4000).padEnd(8,' '),preview_text:f.preview_text.trim()||null,whatsapp:f.whatsapp,sms:f.sms,
   product:f.product||null,category:f.category,channels:f.channels.length?f.channels:['email'],email_design:design,
   whatsapp_template_name:f.whatsapp_template_name.trim()||null,whatsapp_language:f.whatsapp_language,whatsapp_approval:f.whatsapp_approval,
   change_note:f.change_note.trim()||null,...(state?{state,archived_at:state==='archived'?new Date().toISOString():null}:{})};
  const ok=await run(()=>db().from('landshop_comm_templates').update(row).eq('id',t.id).select('id').single(),state?`Template ${state}.`:'Template saved. Saving never sends a message.');
  if(ok)setDirty(false);
 }
 async function testSend(){
  const ch=view;
  if(!testTo){say('Choose a test recipient.',true);return}
  if(dirty){say('Save first, so the test uses this version.',true);return}
  await run(()=>db().rpc('landshop_comm_queue_test_send',{p_template:t.id,p_channel:ch,p_recipient:testTo}),
   'Test queued. It goes out at the next sending run if the channel is connected, and is marked [TEST].',{refresh:false});
 }
 async function loadVersions(){
  const {data,error}=await db().from('landshop_comm_template_versions').select('id,version,created_at,snapshot').eq('template_id',t.id).order('version',{ascending:false}).limit(20);
  if(error){say('Version history is available once the database update is applied.',true);return}
  setVersions(data||[]);
 }
 function restore(v:any){
  const s=v.snapshot||{};
  setF({...f,subject:s.subject||f.subject,headline:s.headline||f.headline,body:s.body||f.body,preview_text:s.preview_text||'',whatsapp:s.whatsapp||'',sms:s.sms||'',change_note:`Restored version ${v.version}`});
  setDesign({theme:{},logo:{},footer:{},...(s.email_design?.blocks?.length?s.email_design:designFromTemplate(s))});setDirty(true);say(`Version ${v.version} loaded. Save to keep it.`);
 }
 const recipients=view==='email'?(testRecipients.email||[]):(testRecipients.phone||[]);

 return <section style={{display:'grid',gap:16,minWidth:0}}>
  {toast}
  <div className="ac-card">
   <div className="ac-row">
    <h2 style={{margin:0}}>{t.id}</h2><Pill value={t.state}/><span className="ac-pill">v{t.version||1}</span>{dirty&&<span className="ac-pill pending">Unsaved changes</span>}
    <span className="ac-spacer"/>
    <button className="ac-btn green" onClick={()=>save()} disabled={busy||!dirty}>Save draft</button>
    {t.state!=='approved'&&<button className="ac-btn deep" onClick={()=>save('approved')} disabled={busy||problems.length>0}>Approve for use</button>}
    {t.state==='approved'&&<button className="ac-btn" onClick={()=>save('suspended')} disabled={busy}>Suspend</button>}
    <button className="ac-btn small" onClick={onDuplicate} disabled={busy}>Duplicate</button>
    {t.state!=='archived'&&<button className="ac-btn small danger" onClick={()=>confirm('Archive this template? Workflows that use it will skip it.')&&save('archived')} disabled={busy}>Archive</button>}
   </div>
   <p style={{margin:'8px 0 0',fontSize:13,color:'#5a7367'}}>Last edited {when(t.edited_at)}. Only approved templates are sent by workflows.</p>
  </div>

  <div className="ac-split wide-right" style={{alignItems:'start'}}>
   <div className="ac-card" style={{display:'grid',gap:14}}>
    <div className="ac-tabs" style={{position:'static'}} role="tablist">
     {(['email','whatsapp','sms'] as const).map(v=><a key={v} href="#" role="tab" aria-selected={view===v} aria-current={view===v?'page':undefined} onClick={e=>{e.preventDefault();setView(v)}}>{v==='sms'?'SMS':v==='whatsapp'?'WhatsApp':'Email'}{!f.channels.includes(v)&&' (off)'}</a>)}
    </div>
    <div className="ac-fields two">
     <label className="ac-field">Product<select className="ac-select" value={f.product} onChange={e=>set({product:e.target.value})}><option value="">General</option>{PRODUCTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
     <label className="ac-field">Kind<select className="ac-select" value={f.category} onChange={e=>set({category:e.target.value})}><option value="transactional">Service update</option><option value="marketing">Marketing (adds unsubscribe)</option></select></label>
    </div>
    <label style={{display:'flex',gap:8,alignItems:'center',fontSize:13}}><input type="checkbox" checked={f.channels.includes(view)} onChange={e=>set({channels:e.target.checked?[...new Set([...f.channels,view])]:f.channels.filter(c=>c!==view)})}/>Use this template on {view==='sms'?'SMS':view==='whatsapp'?'WhatsApp':'email'}</label>

    {view==='email'&&<>
     <label className="ac-field">Subject<input className="ac-input" value={f.subject} maxLength={300} onChange={e=>set({subject:e.target.value})}/></label>
     <label className="ac-field">Preview text<small>Shown next to the subject in the inbox</small><input className="ac-input" value={f.preview_text} maxLength={200} onChange={e=>set({preview_text:e.target.value})}/></label>
     <label className="ac-field">Headline (used by older screens)<input className="ac-input" value={f.headline} maxLength={180} onChange={e=>set({headline:e.target.value})}/></label>
     <div>
      <div className="ac-row"><h3 style={{margin:0}}>Email blocks</h3><span className="ac-spacer"/>
       <select className="ac-select" style={{width:'auto'}} value="" onChange={e=>{if(e.target.value)setBlocks([...design.blocks,newBlock(e.target.value)])}} aria-label="Add a block"><option value="">+ Add block</option>{BLOCKS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></div>
      <p style={{fontSize:12,color:'#5a7367',margin:'4px 0 8px'}}>Drag blocks to reorder. Buttons and images accept Landshop addresses only.</p>
      <div className="ac-blocks">{design.blocks.map((b,i)=><div key={i} className={`ac-block${overIx===i?' drag-over':''}`} draggable onDragStart={()=>setDragIx(i)} onDragOver={e=>{e.preventDefault();setOverIx(i)}} onDragLeave={()=>setOverIx(null)}
       onDrop={()=>{if(dragIx===null||dragIx===i)return;const a=[...design.blocks];const [m]=a.splice(dragIx,1);a.splice(i,0,m);setBlocks(a);setDragIx(null);setOverIx(null)}}>
       <div className="ac-block-head"><b>{BLOCKS.find(x=>x[0]===b.type)?.[1]||b.type}</b><span className="ac-spacer"/>
        <button className="ac-btn small" disabled={i===0} onClick={()=>{const a=[...design.blocks];[a[i-1],a[i]]=[a[i],a[i-1]];setBlocks(a)}} aria-label="Move up">Up</button>
        <button className="ac-btn small" disabled={i===design.blocks.length-1} onClick={()=>{const a=[...design.blocks];[a[i+1],a[i]]=[a[i],a[i+1]];setBlocks(a)}} aria-label="Move down">Down</button>
        <button className="ac-btn small danger" onClick={()=>setBlocks(design.blocks.filter((_,j)=>j!==i))} aria-label="Remove block">Remove</button></div>
       <BlockFields b={b} onChange={nb=>setBlocks(design.blocks.map((x,j)=>j===i?nb:x))}/>
      </div>)}</div>
     </div>
     <details><summary style={{cursor:'pointer',fontWeight:600}}>Colours, logo and footer</summary>
      <div className="ac-fields two" style={{marginTop:10}}>
       {THEME_COLORS.map(([k,l])=><label key={k} className="ac-field">{l}<input type="color" className="ac-input" style={{padding:2}} value={design.theme?.[k]||(DEFAULT_THEME as any)[k]} onChange={e=>{setDesign({...design,theme:{...design.theme,[k]:e.target.value}});setDirty(true)}}/></label>)}
       <label className="ac-field">Corner radius<input type="number" min={0} max={28} className="ac-input" value={design.theme?.radius??14} onChange={e=>{setDesign({...design,theme:{...design.theme,radius:Number(e.target.value)}});setDirty(true)}}/></label>
       <label className="ac-field">Logo width<input type="number" min={70} max={180} className="ac-input" value={design.logo?.width??120} onChange={e=>{setDesign({...design,logo:{...design.logo,width:Number(e.target.value)}});setDirty(true)}}/></label>
       <label className="ac-field">Logo position<select className="ac-select" value={design.logo?.align||'center'} onChange={e=>{setDesign({...design,logo:{...design.logo,align:e.target.value}});setDirty(true)}}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
       <label className="ac-field">Footer note<input className="ac-input" value={design.footer?.note||''} maxLength={200} onChange={e=>{setDesign({...design,footer:{...design.footer,note:e.target.value}});setDirty(true)}}/></label>
      </div></details>
    </>}

    {view==='whatsapp'&&<>
     <label className="ac-field">WhatsApp message<small>For replies inside 24 hours. Messages that start a conversation must use a template approved by Meta.</small>
      <textarea className="ac-textarea" style={{minHeight:160}} value={f.whatsapp} maxLength={1024} onChange={e=>set({whatsapp:e.target.value})}/></label>
     <div className="ac-meter"><span><b>{f.whatsapp.length}</b> / 1024 characters</span></div>
     <div className="ac-fields two">
      <label className="ac-field">Meta template name<input className="ac-input" value={f.whatsapp_template_name} placeholder="e.g. landshop_application_received" onChange={e=>set({whatsapp_template_name:e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,'')})}/></label>
      <label className="ac-field">Language<input className="ac-input" value={f.whatsapp_language} onChange={e=>set({whatsapp_language:e.target.value})}/></label>
      <label className="ac-field">Meta approval<select className="ac-select" value={f.whatsapp_approval} onChange={e=>set({whatsapp_approval:e.target.value})}>
       <option value="not_submitted">Not submitted</option><option value="pending">Submitted, waiting</option><option value="approved">Approved by Meta</option><option value="rejected">Rejected by Meta</option><option value="paused">Paused by Meta</option></select></label>
     </div>
     <p style={{fontSize:12,color:'#5a7367',margin:0}}>WhatsApp sends only when the customer has opted in and this template is approved by Meta. Variables like {'{{first_name}}'} are sent as template parameters in the order they appear.</p>
    </>}

    {view==='sms'&&<>
     <label className="ac-field">SMS<small>Keep it short. Marketing SMS gets “Reply STOP to opt out” added automatically.</small>
      <textarea className="ac-textarea" value={f.sms} maxLength={918} onChange={e=>set({sms:e.target.value})}/></label>
     <div className="ac-meter"><span>Encoding <b>{seg.encoding==='GSM-7'?'standard':'Unicode'}</b></span><span><b>{seg.units}</b> characters with sample values</span>
      <span className={seg.segments>3?'warn':''}><b>{seg.segments}</b> part{seg.segments===1?'':'s'} (each part is billed)</span>{seg.encoding!=='GSM-7'&&<span className="warn">Emoji or special letters ({seg.nonGsm.slice(0,5).join(' ')}) halve the length of each part</span>}</div>
    </>}

    <div><h3>Variables</h3><p style={{fontSize:12,color:'#5a7367',margin:'0 0 6px'}}>Tap to copy. Never put identity numbers, bank details or KYC information in a message.</p>
     <div className="ac-row" style={{gap:6}}>{TEMPLATE_VARIABLES.map((v:any)=><button key={v.key} className="ac-btn small" title={v.label} onClick={()=>{navigator.clipboard?.writeText(`{{${v.key}}}`);say(`Copied {{${v.key}}}`)}}>{`{{${v.key}}}`}</button>)}</div></div>
    {problems.length>0&&<ul className="ac-issues">{problems.map(p=><li key={p}>{p}</li>)}</ul>}
    <label className="ac-field">Change note<small>What changed and why (kept in the version history)</small><input className="ac-input" value={f.change_note} maxLength={500} onChange={e=>set({change_note:e.target.value})}/></label>
   </div>

   <div style={{display:'grid',gap:16,minWidth:0,position:'sticky',top:64}}>
    <div className="ac-card">
     <div className="ac-row"><h3 style={{margin:0}}>Preview</h3><span className="ac-spacer"/>
      {view==='email'&&<div className="ac-devices" role="group" aria-label="Device">{(['desktop','tablet','mobile'] as const).map(d=><button key={d} className={`ac-btn small${device===d?' deep':''}`} onClick={()=>setDevice(d)}>{d}</button>)}</div>}</div>
     <p style={{fontSize:12,color:'#5a7367',margin:'4px 0 10px'}}>Filled with sample values, not real customer data.</p>
     {view==='email'?(preview.ok?<>
      <div style={{fontSize:13,marginBottom:8}}><b>{(preview as any).subject}</b><br/><span style={{color:'#5a7367'}}>{(preview as any).preview}</span></div>
      <div className={`ac-frame ${device}`}><iframe title="Email preview" sandbox="" srcDoc={(preview as any).html}/></div></>
      :<div className="ac-banner">{(preview as any).error}</div>)
     :<div className={`ac-phone${view==='sms'?' sms':''}`}><div className="ac-bubble">{short(view)}</div></div>}
    </div>
    <div className="ac-card">
     <h3>Send a test</h3>
     {pending?<p style={{fontSize:13,color:'#5a7367'}}>Available once the database update is applied.</p>:recipients.length?<div className="ac-row">
      <select className="ac-select" style={{flex:1,minWidth:0}} value={testTo} onChange={e=>setTestTo(e.target.value)} aria-label="Test recipient"><option value="">Choose a test recipient</option>{recipients.map(r=><option key={r} value={r}>{r}</option>)}</select>
      <button className="ac-btn primary" onClick={testSend} disabled={busy}>Send test {view==='sms'?'SMS':view==='whatsapp'?'WhatsApp':'email'}</button></div>
      :<p style={{fontSize:13,color:'#5a7367',margin:0}}>Add your own email or phone number to the test list in Settings first. Tests never go to customers.</p>}
    </div>
    <div className="ac-card">
     <div className="ac-row"><h3 style={{margin:0}}>Version history</h3><span className="ac-spacer"/><button className="ac-btn small" onClick={loadVersions}>Show</button></div>
     {versions&&(versions.length?<ul style={{listStyle:'none',padding:0,margin:'10px 0 0',display:'grid',gap:6}}>{versions.map(v=><li key={v.id} className="ac-row" style={{fontSize:13}}>
      <span>v{v.version} · {when(v.created_at)}{v.snapshot?.change_note?` · ${v.snapshot.change_note}`:''}</span><span className="ac-spacer"/><button className="ac-btn small" onClick={()=>restore(v)}>Load</button></li>)}</ul>
      :<p style={{fontSize:13,color:'#5a7367'}}>No earlier versions yet.</p>)}
    </div>
   </div>
  </div>
 </section>;
}

function newBlock(type:string):Block{
 switch(type){
  case 'heading':return {type,text:'A clear headline',align:'left'};
  case 'text':return {type,text:'Write a short paragraph.'};
  case 'button':return {type,label:'Continue',url:'{{customer_portal_link}}',align:'center'};
  case 'image':return {type,url:'/media/landshop-estate.webp',alt:'Landshop estate'};
  case 'note':return {type,text:'Something the customer should not miss.'};
  case 'spacer':return {type,height:12};
  default:return {type};
 }
}

function BlockFields({b,onChange}:{b:Block;onChange:(b:Block)=>void}){
 const s=(p:Record<string,any>)=>onChange({...b,...p});
 const align=<select className="ac-select" value={b.align||'left'} onChange={e=>s({align:e.target.value})} aria-label="Alignment"><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select>;
 switch(b.type){
  case 'heading':return <div className="ac-fields two"><input className="ac-input" value={b.text||''} maxLength={180} onChange={e=>s({text:e.target.value})} aria-label="Heading text"/>{align}</div>;
  case 'text':return <><textarea className="ac-textarea" value={b.text||''} maxLength={1500} onChange={e=>s({text:e.target.value})} aria-label="Paragraph"/><small style={{color:'#5a7367'}}>Use **double stars** for bold.</small></>;
  case 'note':return <textarea className="ac-textarea" style={{minHeight:64}} value={b.text||''} maxLength={600} onChange={e=>s({text:e.target.value})} aria-label="Highlight text"/>;
  case 'button':return <div className="ac-fields two"><input className="ac-input" value={b.label||''} maxLength={40} onChange={e=>s({label:e.target.value})} aria-label="Button label"/>
   <input className="ac-input" value={b.url||''} onChange={e=>s({url:e.target.value})} aria-label="Button link" placeholder="https://www.landshopnigeria.com/…"/>{align}
   <input type="color" className="ac-input" style={{padding:2}} value={b.background||'#f26b10'} onChange={e=>s({background:e.target.value})} aria-label="Button colour"/></div>;
  case 'image':return <div className="ac-fields two"><input className="ac-input" value={b.url||''} onChange={e=>s({url:e.target.value})} aria-label="Image address" placeholder="/media/….webp"/>
   <input className="ac-input" value={b.alt||''} maxLength={120} onChange={e=>s({alt:e.target.value})} aria-label="Image description" placeholder="Describe the image"/></div>;
  case 'spacer':return <input type="number" min={4} max={48} className="ac-input" value={b.height||12} onChange={e=>s({height:Number(e.target.value)})} aria-label="Space height"/>;
  default:return null;
 }
}
