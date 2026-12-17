'use client';
// Visual workflow builder. Drag steps onto the canvas, move them, connect outputs
// (next / yes / no / event / timeout) to the next step, and configure each step on
// the right. Validation is the same code the engine uses, so a workflow that saves
// cleanly is one the engine can run. Activation goes through a database function
// that refuses live use while any business rule is unconfirmed.
import {useEffect, useMemo, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {NODE_TYPES, EVENT_TYPES, STAGES, CHANNELS, normaliseGraph, validateGraph, simulate} from '../../../../../packages/shared/comm/engine-core.mjs';
import {PRODUCTS, productLabel, when, db, useAction, Pill, Empty} from './ui';

type Node={id:string;type:string;label:string;x:number;y:number;config:Record<string,any>};
type Edge={from:string;to:string;label:string};
type Graph={nodes:Node[];edges:Edge[]};
type Rule={label:string;value:string;confirmed:boolean;source?:string};
type Workflow=Record<string,any>;

const COLORS:Record<string,string>={trigger:'#073f34',condition:'#7a5af8',delay:'#5a7367',send:'#f26b10',task:'#2e90fa',wait:'#d4a106',stage:'#2ba47a',goal:'#12b76a',end:'#98a2b3'};
const EVENT_LABEL=(e:string)=>e.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const TASKS:[string,string][]=[['call','Phone call'],['review','Review'],['document_check','Check documents'],['inspection','Arrange inspection'],['follow_up','Follow up'],['payment_check','Confirm payment'],['handover','Handover']];
const FIELDS:[string,string][]=[
 ['event.metadata.kind','Event: product form'],['event.metadata.stage','Event: stage'],['event.metadata.outcome','Event: outcome'],
 ['event.metadata.signal','Staff signal'],['contact.marketing_consent','Customer: marketing consent'],['contact.whatsapp_opt_in','Customer: WhatsApp opt-in'],
 ['interest.stage','Journey stage'],['interest.score','Interest score'],['run.context.attempts','Attempts so far']
];
const NW=200,NH=96;

function summary(n:Node,templates:Map<string,any>){
 const c=n.config||{};
 switch(n.type){
  case 'trigger':return c.event?EVENT_LABEL(c.event)+(c.product?` · ${productLabel(c.product)}`:''):'Choose an event';
  case 'condition':return c.field?`${FIELDS.find(f=>f[0]===c.field)?.[1]||c.field} ${c.op||'eq'} ${c.value??''}`:'Choose what to check';
  case 'delay':return c.amount?`Wait ${c.amount} ${c.unit||'hours'}`:'Set a length';
  case 'send':return c.template?`${(c.channels||[]).join(' + ')||'no channel'} · ${templates.get(c.template)?.subject||c.template}`:'Choose a template';
  case 'task':return c.task_type?`${TASKS.find(t=>t[0]===c.task_type)?.[1]||c.task_type}${c.role?' · '+c.role:''}`:'Choose a task';
  case 'wait':return (c.signal?`Staff signal: ${c.signal}`:c.event?EVENT_LABEL(c.event):'Choose what to wait for')+(c.timeout?.amount?` · up to ${c.timeout.amount} ${c.timeout.unit}`:'');
  case 'stage':return c.stage?`Stage: ${c.stage}`:'Choose a stage';
  case 'goal':return c.goal||'Journey goal reached';
  default:return 'End of this path';
 }
}

export default function WorkflowBuilder({workflows,templates,selected,pending}:{workflows:Workflow[];templates:any[];selected:string|null;pending:boolean}){
 const router=useRouter();
 const {run,busy,toast,say}=useAction();
 const current=workflows.find(w=>w.id===selected)||workflows[0]||null;
 const tplMap=useMemo(()=>new Map(templates.map(t=>[t.id,t])),[templates]);
 const [graph,setGraph]=useState<Graph>(()=>normaliseGraph(current?.draft_graph) as Graph);
 const [meta,setMeta]=useState(()=>pickMeta(current));
 const [rules,setRules]=useState<Record<string,Rule>>(()=>(current?.settings?.rules||{}));
 const [sel,setSel]=useState<string|null>(null);
 const [linking,setLinking]=useState<{from:string;label:string}|null>(null);
 const [dirty,setDirty]=useState(false);
 const [newName,setNewName]=useState('');
 const [runs,setRuns]=useState<any[]|null>(null);
 const canvas=useRef<HTMLDivElement>(null);
 const drag=useRef<{id:string;dx:number;dy:number}|null>(null);

 useEffect(()=>{setGraph(normaliseGraph(current?.draft_graph) as Graph);setMeta(pickMeta(current));setRules(current?.settings?.rules||{});setSel(null);setDirty(false);setRuns(null)},[current?.id,current?.updated_at]);
 useEffect(()=>{if(!dirty)return;const h=(e:BeforeUnloadEvent)=>{e.preventDefault()};window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h)},[dirty]);
 useEffect(()=>{
  if(!current||pending)return;
  db().from('automation_runs').select('id,status,mode,contact_id,product,current_node,waiting_until,started_at,completed_at,cancel_reason,error_code')
   .eq('workflow_id',current.id).neq('mode','rehearsal').order('started_at',{ascending:false}).limit(50).then(({data})=>setRuns(data||[]));
 },[current?.id,pending]);

 const issues=useMemo(()=>validateGraph(graph,{templates:new Set(templates.map(t=>t.id))}),[graph,templates]);
 const unconfirmed=Object.values(rules).filter(r=>!r.confirmed).length;
 const node=graph.nodes.find(n=>n.id===sel)||null;
 const change=(g:Graph)=>{setGraph(g);setDirty(true)};
 const upd=(id:string,patch:Partial<Node>)=>change({...graph,nodes:graph.nodes.map(n=>n.id===id?{...n,...patch}:n)});
 const cfg=(id:string,patch:Record<string,any>)=>{const n=graph.nodes.find(x=>x.id===id);if(n)upd(id,{config:{...n.config,...patch}})};

 function addNode(type:string,x?:number,y?:number){
  const el=canvas.current;
  const px=x??((el?.scrollLeft||0)+60+(graph.nodes.length%4)*30),py=y??((el?.scrollTop||0)+60+(graph.nodes.length%6)*24);
  let i=graph.nodes.length+1;while(graph.nodes.some(n=>n.id===`${type}_${i}`))i++;
  const n:Node={id:`${type}_${i}`,type,label:NODE_TYPES[type as keyof typeof NODE_TYPES].label,x:Math.max(10,px),y:Math.max(10,py),
   config:type==='send'?{channels:['email'],purpose:'transactional'}:type==='delay'?{amount:1,unit:'days'}:type==='wait'?{timeout:{amount:3,unit:'days'}}:{}};
  change({...graph,nodes:[...graph.nodes,n]});setSel(n.id);
 }
 function removeSelected(){
  if(!sel)return;
  change({nodes:graph.nodes.filter(n=>n.id!==sel),edges:graph.edges.filter(e=>e.from!==sel&&e.to!==sel)});setSel(null);
 }
 function connect(to:string){
  if(!linking||linking.from===to){setLinking(null);return}
  const edges=graph.edges.filter(e=>!(e.from===linking.from&&e.label===linking.label));
  change({...graph,edges:[...edges,{from:linking.from,to,label:linking.label}]});setLinking(null);
 }
 function onPointerDown(e:React.PointerEvent,n:Node){
  if((e.target as HTMLElement).closest('button'))return;
  if(linking){connect(n.id);return}
  setSel(n.id);
  const r=(e.currentTarget as HTMLElement).getBoundingClientRect();
  drag.current={id:n.id,dx:e.clientX-r.left,dy:e.clientY-r.top};
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
 }
 function onPointerMove(e:React.PointerEvent){
  const d=drag.current,el=canvas.current;if(!d||!el)return;
  const r=el.getBoundingClientRect();
  const x=Math.round((e.clientX-r.left+el.scrollLeft-d.dx)/10)*10,y=Math.round((e.clientY-r.top+el.scrollTop-d.dy)/10)*10;
  setGraph(g=>({...g,nodes:g.nodes.map(n=>n.id===d.id?{...n,x:Math.max(0,x),y:Math.max(0,y)}:n)}));setDirty(true);
 }
 function onDrop(e:React.DragEvent){
  e.preventDefault();const type=e.dataTransfer.getData('text/x-step');const el=canvas.current;
  if(!type||!el||!(type in NODE_TYPES))return;
  const r=el.getBoundingClientRect();addNode(type,e.clientX-r.left+el.scrollLeft-NW/2,e.clientY-r.top+el.scrollTop-20);
 }
 function onKey(e:React.KeyboardEvent){
  if((e.key==='Delete'||e.key==='Backspace')&&sel&&!(e.target as HTMLElement).closest('input,textarea,select'))removeSelected();
  if(e.key==='Escape')setLinking(null);
 }

 async function save(){
  if(!current)return;
  const settings={...(current.settings||{}),rules};delete (settings as any).live;
  const ok=await run(()=>db().rpc('landshop_automation_save_workflow',{p_workflow:current.id,p_name:meta.name,p_description:meta.description,p_graph:graph,
   p_settings:settings,p_category:meta.category,p_product:meta.product,p_entry_limit:meta.entry_limit,p_responsible_role:meta.responsible_role}),'Workflow saved.');
  if(ok)setDirty(false);
 }
 async function state(s:string,live=false){
  if(!current)return;
  if(dirty){say('Save your changes first.',true);return}
  if(s==='active'&&issues.length){say('Fix the problems listed before activating.',true);return}
  await run(()=>db().rpc('landshop_automation_set_state',{p_workflow:current.id,p_state:s,p_live:live}),
   s==='active'?(live?'Workflow is live.':'Workflow is active in test mode.'):`Workflow ${s}.`);
 }
 async function create(copy?:string){
  const name=copy?`${current?.name} (copy)`:newName.trim();
  if(name.length<3){say('Give the workflow a name of at least 3 letters.',true);return}
  const w:any=await run(()=>db().rpc('landshop_automation_new_workflow',{p_name:name,p_category:'journey',p_product:null,p_copy_from:copy||null}),copy?'Workflow duplicated.':'Workflow created.',{refresh:false});
  if(w?.id){setNewName('');router.push(`/admin/automation-centre?tab=workflows&id=${w.id}`);router.refresh()}
 }
 async function signal(runId:string){
  const s=prompt('Signal name (for example inspection_done, equity_paid, offer_accepted)');
  if(!s)return;
  await run(()=>db().rpc('landshop_automation_signal',{p_run:runId,p_signal:s.trim().toLowerCase().replace(/[^a-z0-9_]+/g,'_'),p_note:null}),'Signal recorded. The journey moves on at the next engine run.');
 }
 async function cancelRun(runId:string){
  if(!confirm('Stop this customer\'s journey? Queued messages for it are cancelled.'))return;
  await run(()=>db().rpc('landshop_automation_cancel_run',{p_run:runId,p_reason:'cancelled_by_staff'}),'Journey stopped.');
  setRuns(r=>r?.map(x=>x.id===runId?{...x,status:'cancelled'}:x)||null);
 }

 const pos=new Map(graph.nodes.map(n=>[n.id,n]));
 return <div className="ac-split">
  {toast}
  <aside className="ac-card" aria-label="Workflows">
   <h2>Workflows</h2>
   <div className="ac-row" style={{margin:'8px 0 12px'}}>
    <input className="ac-input" style={{flex:1,minWidth:0}} placeholder="New workflow name" value={newName} onChange={e=>setNewName(e.target.value)} aria-label="New workflow name"/>
    <button className="ac-btn green small" onClick={()=>create()} disabled={busy||pending}>Create</button>
   </div>
   {workflows.length?<div className="ac-list">{workflows.map(w=><button key={w.id} aria-current={w.id===current?.id} onClick={()=>{if(dirty&&!confirm('Leave without saving?'))return;router.push(`/admin/automation-centre?tab=workflows&id=${w.id}`)}}>
    <b>{w.name}</b><span><Pill value={w.state}/> {productLabel(w.product)}{w.settings?.live?' · live':''}</span></button>)}</div>
    :<Empty title="No workflows yet">Name one above to start.</Empty>}
  </aside>

  {!current?<section className="ac-card"><Empty title="Choose or create a workflow"/></section>:
  <section style={{display:'grid',gap:16,minWidth:0}} onKeyDown={onKey}>
   <div className="ac-card">
    <div className="ac-row">
     <h2 style={{margin:0}}>{meta.name||'Untitled workflow'}</h2><Pill value={current.state}/>{current.settings?.live&&<Pill value="active" label="live"/>}
     {dirty&&<span className="ac-pill pending">Unsaved changes</span>}
     <span className="ac-spacer"/>
     <button className="ac-btn green" onClick={save} disabled={busy||pending||!dirty}>Save</button>
     {current.state==='active'?<button className="ac-btn" onClick={()=>state('paused')} disabled={busy}>Pause</button>
      :<button className="ac-btn deep" onClick={()=>state('active',false)} disabled={busy||pending}>Activate (test mode)</button>}
     <button className="ac-btn primary" onClick={()=>state('active',true)} disabled={busy||pending||unconfirmed>0} title={unconfirmed?'Confirm every business rule first':'Send to real customers'}>Go live</button>
     <button className="ac-btn small" onClick={()=>create(current.id)} disabled={busy||pending}>Duplicate</button>
     {current.state!=='archived'&&<button className="ac-btn small danger" onClick={()=>confirm('Archive this workflow? It stops and is hidden from active lists.')&&state('archived')} disabled={busy}>Archive</button>}
    </div>
    {unconfirmed>0&&<p className="ac-banner" style={{marginTop:12}}><span><strong>{unconfirmed} business rule{unconfirmed>1?'s are':' is'} not confirmed.</strong> Amounts, percentages and periods from the diagrams must be checked against approved Landshop policy before this workflow can go live. It can still run in test mode.</span></p>}
   </div>

   <div className="ac-builder">
    <div className="ac-card ac-palette" aria-label="Steps you can add">
     <h3 style={{width:'100%'}}>Add a step</h3>
     {Object.entries(NODE_TYPES).map(([k,v])=><button key={k} draggable onDragStart={e=>e.dataTransfer.setData('text/x-step',k)} onClick={()=>addNode(k)}><i style={{background:COLORS[k]}}/>{v.label}</button>)}
     <p style={{fontSize:12,color:'#5a7367',margin:'6px 0 0'}}>Drag onto the canvas or tap to add. To connect, tap an output on a step, then tap the next step.</p>
    </div>

    <div ref={canvas} className="ac-canvas" onDragOver={e=>e.preventDefault()} onDrop={onDrop} onPointerMove={onPointerMove} onPointerUp={()=>{drag.current=null}}
     onClick={e=>{if(e.target===e.currentTarget||(e.target as HTMLElement).classList.contains('ac-canvas-inner')){setSel(null);setLinking(null)}}} role="application" aria-label="Workflow canvas">
     <div className="ac-canvas-inner">
      <svg aria-hidden="true">{graph.edges.map((e,i)=>{const a=pos.get(e.from),b=pos.get(e.to);if(!a||!b)return null;
       const x1=a.x+NW/2,y1=a.y+NH,x2=b.x+NW/2,y2=b.y,mid=(y1+y2)/2;
       const d=y2>y1?`M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${y2}`:`M${x1},${y1} C${x1},${y1+80} ${x2+(x2>x1?-160:160)},${y2-80} ${x2},${y2}`;
       return <g key={i}><path d={d} className={e.label}/>{e.label!=='next'&&<text x={(x1+x2)/2+6} y={mid}>{e.label}</text>}<path d={`M${x2-5},${y2-8} L${x2},${y2} L${x2+5},${y2-8}`} className={e.label}/></g>})}</svg>
      {graph.nodes.map(n=>{const bad=issues.some((s:string)=>s.includes(`"${n.label||n.type}"`));const outs=NODE_TYPES[n.type as keyof typeof NODE_TYPES]?.outputs||[];
       return <div key={n.id} className={`ac-node${bad?' invalid':''}${linking&&linking.from!==n.id?' target-hint':''}`} style={{left:n.x,top:n.y}} tabIndex={0} aria-selected={sel===n.id}
        onPointerDown={e=>onPointerDown(e,n)} onKeyDown={e=>{if(e.key==='Enter'){linking?connect(n.id):setSel(n.id)}}}>
        <small><i style={{background:COLORS[n.type]}}/>{NODE_TYPES[n.type as keyof typeof NODE_TYPES]?.label||n.type}</small>
        <b>{n.label}</b><em>{summary(n,tplMap)}</em>
        {outs.length>0&&<div className="ac-ports">{outs.map((o:string)=><button key={o} data-linking={linking?.from===n.id&&linking.label===o} onClick={ev=>{ev.stopPropagation();setLinking(linking?.from===n.id&&linking.label===o?null:{from:n.id,label:o})}} aria-label={`Connect ${o} from ${n.label}`}>{o}</button>)}</div>}
       </div>})}
     </div>
    </div>

    <div className="ac-card" style={{display:'grid',gap:12,alignContent:'start'}}>
     {node?<>
      <div className="ac-row"><h3 style={{margin:0}}>{NODE_TYPES[node.type as keyof typeof NODE_TYPES]?.label}</h3><span className="ac-spacer"/><button className="ac-btn small danger" onClick={removeSelected}>Delete step</button></div>
      <label className="ac-field">Name<input className="ac-input" value={node.label} maxLength={80} onChange={e=>upd(node.id,{label:e.target.value})}/></label>
      <StepConfig node={node} templates={templates} rules={rules} cfg={p=>cfg(node.id,p)}/>
      {graph.edges.filter(e=>e.from===node.id).map((e,i)=><div key={i} className="ac-row" style={{fontSize:13}}><span>{e.label} to <b>{pos.get(e.to)?.label}</b></span><span className="ac-spacer"/>
       <button className="ac-btn small" onClick={()=>change({...graph,edges:graph.edges.filter(x=>x!==e)})}>Remove link</button></div>)}
     </>:<WorkflowSettings meta={meta} setMeta={m=>{setMeta(m);setDirty(true)}} rules={rules} setRules={r=>{setRules(r);setDirty(true)}}/>}
     <div>
      <h3>Checks</h3>
      {issues.length?<ul className="ac-issues">{issues.map((s:string)=><li key={s}>{s}</li>)}</ul>:<p style={{margin:0,color:'#0d6040',fontSize:13}}>No problems found. The engine can run this workflow.</p>}
     </div>
    </div>
   </div>

   <Simulator graph={graph} onFocus={id=>setSel(id)}/>

   <div className="ac-card">
    <h2>Customer journeys in this workflow</h2><p>Each row is one customer moving through the steps. Staff signals move a waiting journey forward (for example after an inspection or payment).</p>
    {pending?<Empty title="Available once the database update is applied"/>:runs===null?<p>Loading…</p>:runs.length?<div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Started</th><th>Status</th><th>Mode</th><th>Product</th><th>Current step</th><th>Waiting until</th><th></th></tr></thead><tbody>
     {runs.map(r=><tr key={r.id}><td>{when(r.started_at)}</td><td><Pill value={r.status}/>{r.cancel_reason&&<small style={{display:'block',color:'#5a7367'}}>{r.cancel_reason}</small>}</td><td><Pill value={r.mode==='test'?'test':'active'} label={r.mode}/></td>
      <td>{productLabel(r.product)}</td><td>{pos.get(r.current_node)?.label||r.current_node||''}</td><td>{when(r.waiting_until)}</td>
      <td><div className="ac-row">{['running','waiting','queued'].includes(r.status)&&<><button className="ac-btn small" onClick={()=>signal(r.id)}>Signal</button><button className="ac-btn small danger" onClick={()=>cancelRun(r.id)}>Stop</button></>}</div></td></tr>)}
    </tbody></table></div>:<Empty title="No customers have entered this workflow yet"/>}
   </div>
  </section>}
 </div>;
}

function pickMeta(w:Workflow|null){
 return {name:w?.name||'',description:w?.description||'',category:w?.category||'journey',product:w?.product||'',entry_limit:w?.entry_limit||'once_per_product',responsible_role:w?.responsible_role||''};
}

function WorkflowSettings({meta,setMeta,rules,setRules}:{meta:ReturnType<typeof pickMeta>;setMeta:(m:ReturnType<typeof pickMeta>)=>void;rules:Record<string,Rule>;setRules:(r:Record<string,Rule>)=>void}){
 const [key,setKey]=useState('');
 return <>
  <h3 style={{margin:0}}>Workflow settings</h3>
  <label className="ac-field">Name<input className="ac-input" value={meta.name} maxLength={120} onChange={e=>setMeta({...meta,name:e.target.value})}/></label>
  <label className="ac-field">Description<textarea className="ac-textarea" value={meta.description} maxLength={600} onChange={e=>setMeta({...meta,description:e.target.value})}/></label>
  <div className="ac-fields two">
   <label className="ac-field">Type<select className="ac-select" value={meta.category} onChange={e=>setMeta({...meta,category:e.target.value})}>
    <option value="journey">Customer journey</option><option value="transactional">Service updates</option><option value="marketing">Marketing</option><option value="servicing">Account servicing</option></select></label>
   <label className="ac-field">Product<select className="ac-select" value={meta.product} onChange={e=>setMeta({...meta,product:e.target.value})}>
    <option value="">All products</option>{PRODUCTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   <label className="ac-field">Who can enter<select className="ac-select" value={meta.entry_limit} onChange={e=>setMeta({...meta,entry_limit:e.target.value})}>
    <option value="once">Once per customer</option><option value="once_per_product">Once per customer per product</option><option value="every_time">Every time the trigger happens</option></select></label>
   <label className="ac-field">Responsible team<input className="ac-input" value={meta.responsible_role} maxLength={60} placeholder="e.g. Business development" onChange={e=>setMeta({...meta,responsible_role:e.target.value})}/></label>
  </div>
  <div>
   <h3>Business rules</h3>
   <p style={{fontSize:12,color:'#5a7367',margin:'0 0 8px'}}>Figures this journey depends on. Each must be confirmed against approved policy before live use.</p>
   <div style={{display:'grid',gap:8}}>{Object.entries(rules).map(([k,r])=><div key={k} className="ac-block">
    <div className="ac-block-head"><b style={{textTransform:'none'}}>{r.label||k}</b><span className="ac-spacer"/><Pill value={r.confirmed?'approved':'pending'} label={r.confirmed?'confirmed':'not confirmed'}/></div>
    <input className="ac-input" value={r.value} onChange={e=>setRules({...rules,[k]:{...r,value:e.target.value,confirmed:false}})} aria-label={`${r.label} value`}/>
    {r.source&&<small style={{color:'#5a7367'}}>Source: {r.source}</small>}
    <div className="ac-row"><label style={{display:'flex',gap:8,alignItems:'center',fontSize:13}}><input type="checkbox" checked={r.confirmed} onChange={e=>setRules({...rules,[k]:{...r,confirmed:e.target.checked}})}/>Confirmed against approved Landshop policy</label>
     <span className="ac-spacer"/><button className="ac-btn small" onClick={()=>{const c={...rules};delete c[k];setRules(c)}}>Remove</button></div>
   </div>)}</div>
   <div className="ac-row" style={{marginTop:8}}><input className="ac-input" style={{flex:1}} placeholder="New rule name" value={key} onChange={e=>setKey(e.target.value)}/>
    <button className="ac-btn small" onClick={()=>{const k=key.trim().toLowerCase().replace(/[^a-z0-9]+/g,'_');if(k){setRules({...rules,[k]:{label:key.trim(),value:'',confirmed:false}});setKey('')}}}>Add rule</button></div>
  </div>
 </>;
}

function StepConfig({node,templates,cfg,rules}:{node:Node;templates:any[];cfg:(p:Record<string,any>)=>void;rules:Record<string,Rule>}){
 const c=node.config||{};
 const dur=(k:'amount'|'unit',v:any,base:any={})=>({...base,[k]:k==='amount'?Number(v):v});
 switch(node.type){
  case 'trigger':return <>
   <label className="ac-field">Starts when<select className="ac-select" value={c.event||''} onChange={e=>cfg({event:e.target.value})}><option value="">Choose an event</option>{EVENT_TYPES.map((e:string)=><option key={e} value={e}>{EVENT_LABEL(e)}</option>)}</select></label>
   <label className="ac-field">Only for product<select className="ac-select" value={c.product||''} onChange={e=>cfg({product:e.target.value||undefined})}><option value="">Any product</option>{PRODUCTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   <label className="ac-field">Extra conditions<small>One per line, like kind=mortgage_xtra</small>
    <textarea className="ac-textarea" value={Object.entries(c.conditions||{}).map(([k,v])=>`${k}=${Array.isArray(v)?v.join('|'):v}`).join('\n')}
     onChange={e=>cfg({conditions:Object.fromEntries(e.target.value.split('\n').map(l=>l.split('=')).filter(p=>p.length===2&&p[0].trim()).map(([k,v])=>[k.trim(),v.includes('|')?v.split('|').map(s=>s.trim()):v.trim()]))})}/></label></>;
  case 'condition':return <>
   <label className="ac-field">Check<select className="ac-select" value={c.field||''} onChange={e=>cfg({field:e.target.value})}><option value="">Choose</option>{FIELDS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   <div className="ac-fields two">
    <label className="ac-field">Is<select className="ac-select" value={c.op||'eq'} onChange={e=>cfg({op:e.target.value})}>
     <option value="eq">equal to</option><option value="neq">not equal to</option><option value="in">one of</option><option value="exists">set</option><option value="missing">not set</option><option value="gte">at least</option><option value="lte">at most</option></select></label>
    {!['exists','missing'].includes(c.op)&&<label className="ac-field">Value<input className="ac-input" value={c.value??''} onChange={e=>cfg({value:e.target.value})}/></label>}
   </div><p style={{fontSize:12,color:'#5a7367',margin:0}}>Connect “yes” and “no” to the next steps.</p></>;
  case 'delay':return <div className="ac-fields two">
   <label className="ac-field">Wait<input type="number" min={1} className="ac-input" value={c.amount??''} onChange={e=>cfg({amount:Number(e.target.value)})}/></label>
   <label className="ac-field">Unit<select className="ac-select" value={c.unit||'hours'} onChange={e=>cfg({unit:e.target.value})}><option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option></select></label></div>;
  case 'send':return <>
   <label className="ac-field">Template<select className="ac-select" value={c.template||''} onChange={e=>cfg({template:e.target.value})}><option value="">Choose a template</option>
    {templates.filter(t=>t.state!=='archived').map(t=><option key={t.id} value={t.id}>{t.id} · {t.subject}{t.state!=='approved'?' (not approved)':''}</option>)}</select></label>
   <fieldset className="ac-field" style={{border:0,padding:0,margin:0}}><legend>Channels</legend><div className="ac-row">{CHANNELS.map((ch:string)=><label key={ch} style={{display:'flex',gap:6,alignItems:'center',fontWeight:500}}>
    <input type="checkbox" checked={(c.channels||[]).includes(ch)} onChange={e=>cfg({channels:e.target.checked?[...(c.channels||[]),ch]:(c.channels||[]).filter((x:string)=>x!==ch)})}/>{ch==='sms'?'SMS':ch==='whatsapp'?'WhatsApp':'Email'}</label>)}</div></fieldset>
   <label className="ac-field">Kind of message<select className="ac-select" value={c.purpose||'transactional'} onChange={e=>cfg({purpose:e.target.value})}>
    <option value="transactional">Service update (about their application or account)</option><option value="marketing">Marketing (needs consent; quiet hours and limits apply)</option></select></label>
   <label style={{display:'flex',gap:8,alignItems:'center',fontSize:13}}><input type="checkbox" checked={c.mode==='first_available'} onChange={e=>cfg({mode:e.target.checked?'first_available':'all'})}/>Send only on the first channel that can reach the customer, in the order ticked</label>
   {Object.keys(rules).length>0&&<fieldset className="ac-field" style={{border:0,padding:0,margin:0}}><legend>Uses these business rules</legend><small>In live mode this message is held until every rule ticked here is confirmed.</small>
    {Object.entries(rules).map(([k,r])=><label key={k} style={{display:'flex',gap:6,alignItems:'center',fontWeight:500}}><input type="checkbox" checked={(c.rules||[]).includes(k)}
     onChange={e=>cfg({rules:e.target.checked?[...(c.rules||[]),k]:(c.rules||[]).filter((x:string)=>x!==k)})}/>{r.label||k}{!r.confirmed&&<span className="ac-pill pending">not confirmed</span>}</label>)}</fieldset>}</>;
  case 'task':return <>
   <label className="ac-field">Task<select className="ac-select" value={c.task_type||''} onChange={e=>cfg({task_type:e.target.value})}><option value="">Choose</option>{TASKS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   <label className="ac-field">Team<input className="ac-input" value={c.role||''} placeholder="e.g. Customer service" onChange={e=>cfg({role:e.target.value})}/></label>
   <label className="ac-field">Instructions for staff<textarea className="ac-textarea" value={c.note||''} maxLength={400} onChange={e=>cfg({note:e.target.value})}/></label>
   <label className="ac-field">Due after (hours)<input type="number" min={1} className="ac-input" value={c.due_hours??24} onChange={e=>cfg({due_hours:Number(e.target.value)})}/></label></>;
  case 'wait':return <>
   <label className="ac-field">Wait for event<select className="ac-select" value={c.event||''} onChange={e=>cfg({event:e.target.value||undefined})}><option value="">None</option>{EVENT_TYPES.map((e:string)=><option key={e} value={e}>{EVENT_LABEL(e)}</option>)}</select></label>
   <label className="ac-field">or a staff signal<small>e.g. inspection_done, offer_accepted, equity_paid</small><input className="ac-input" value={c.signal||''} onChange={e=>cfg({signal:e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,'')||undefined})}/></label>
   <div className="ac-fields two">
    <label className="ac-field">Give up after<input type="number" min={1} className="ac-input" value={c.timeout?.amount??''} onChange={e=>cfg({timeout:dur('amount',e.target.value,c.timeout)})}/></label>
    <label className="ac-field">Unit<select className="ac-select" value={c.timeout?.unit||'days'} onChange={e=>cfg({timeout:dur('unit',e.target.value,c.timeout)})}><option value="hours">hours</option><option value="days">days</option></select></label>
   </div><p style={{fontSize:12,color:'#5a7367',margin:0}}>Connect “event” for when it happens and “timeout” for when it does not.</p></>;
  case 'stage':return <label className="ac-field">Journey stage<select className="ac-select" value={c.stage||''} onChange={e=>cfg({stage:e.target.value})}><option value="">Choose</option>{STAGES.map((s:string)=><option key={s} value={s}>{s}</option>)}</select></label>;
  case 'goal':return <label className="ac-field">Goal<input className="ac-input" value={c.goal||''} placeholder="e.g. Application submitted" onChange={e=>cfg({goal:e.target.value})}/></label>;
  default:return <p style={{fontSize:13,color:'#5a7367',margin:0}}>The journey ends here.</p>;
 }
}

// Dry run: walk a sample customer through the steps on screen, with no sending.
function Simulator({graph,onFocus}:{graph:Graph;onFocus:(id:string)=>void}){
 const waits=graph.nodes.filter(n=>n.type==='wait');
 const triggers=graph.nodes.filter(n=>n.type==='trigger');
 const [choices,setChoices]=useState<Record<string,string>>({});
 const [consent,setConsent]=useState(true);
 const [wa,setWa]=useState(true);
 const [trigger,setTrigger]=useState('');
 const result=useMemo(()=>{try{return simulate(graph,{ctx:{contact:{marketing_consent:consent,whatsapp_opt_in:wa,sms_opt_in:true},event:{metadata:{}}},choices,triggerNode:trigger||null})}catch(e:any){return {steps:[],outcome:'error: '+e.message,days:0}}},[graph,choices,consent,wa,trigger]);
 const icon:Record<string,string>={trigger:'Start',send:'Message',task:'Staff task',stage:'Stage',goal:'Goal',delay:'Wait',wait:'Wait'};
 return <div className="ac-card">
  <div className="ac-row"><h2 style={{margin:0}}>Test this journey</h2><span className="ac-pill test">dry run, nothing is sent</span></div>
  <p style={{marginTop:6}}>Choose what happens at each waiting step and see exactly which messages and staff tasks the customer gets, and when. Updates as you edit.</p>
  <div className="ac-row" style={{marginBottom:10}}>
   {triggers.length>1&&<select className="ac-select" style={{width:'auto'}} value={trigger} onChange={e=>setTrigger(e.target.value)} aria-label="Start from"><option value="">First trigger</option>{triggers.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>}
   <label style={{display:'flex',gap:6,alignItems:'center',fontSize:13}}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Customer allows marketing</label>
   <label style={{display:'flex',gap:6,alignItems:'center',fontSize:13}}><input type="checkbox" checked={wa} onChange={e=>setWa(e.target.checked)}/>Opted in to WhatsApp</label>
   <span className="ac-spacer"/><button className="ac-btn small" onClick={()=>setChoices(Object.fromEntries(waits.map(w=>[w.id,'timeout'])))}>Everything times out</button><button className="ac-btn small" onClick={()=>setChoices({})}>Everything happens</button>
  </div>
  {waits.length>0&&<details style={{marginBottom:10}}><summary style={{cursor:'pointer',fontWeight:600,fontSize:14}}>Waiting steps ({waits.length})</summary>
   <div className="ac-fields two" style={{marginTop:8}}>{waits.map(w=><label key={w.id} className="ac-field">{w.label}<select className="ac-select" value={choices[w.id]||'event'} onChange={e=>setChoices({...choices,[w.id]:e.target.value})}>
    <option value="event">It happens</option><option value="timeout">It does not happen in time</option></select></label>)}</div></details>}
  <ol style={{listStyle:'none',margin:0,padding:0,display:'grid',gridTemplateColumns:'minmax(0,1fr)',gap:6}}>
   {result.steps.map((s:any,i:number)=><li key={i}><button className="ac-btn small" style={{justifyContent:'flex-start',flexWrap:'wrap',rowGap:4,width:'100%',minWidth:0,height:'auto',minHeight:36,padding:'6px 12px',whiteSpace:'normal',textAlign:'left',borderRadius:10}} onClick={()=>onFocus(s.node)}>
    <span style={{minWidth:62,color:'#5a7367'}}>Day {s.day}</span><span className={`ac-pill ${s.type==='send'?'pending':s.type==='goal'?'approved':s.type==='task'?'test':''}`}>{icon[s.type]||s.type}</span><b style={{fontWeight:600}}>{s.label}</b><span style={{color:'#5a7367',fontWeight:400}}>{s.detail}</span></button></li>)}
  </ol>
  <p style={{margin:'10px 0 0',fontSize:13}}><b>Result:</b> {result.outcome} after about {result.days} days. Messages: {result.steps.filter((s:any)=>s.type==='send').length}. Staff tasks: {result.steps.filter((s:any)=>s.type==='task').length}.</p>
 </div>;
}
