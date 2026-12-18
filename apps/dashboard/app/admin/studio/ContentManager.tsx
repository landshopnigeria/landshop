'use client';
/** CMS lists that blocks read from: testimonials, FAQs and redirects (team, archive and partner logos stay in Collections). */
import {useCallback,useEffect,useState} from 'react';
import type {StudioBackend,CollectionItem,Redirect,Rights,Grant} from './backend';
import I from './StudioIcon';

type Kind='testimonials'|'faqs'|'redirects'|'access';
const fieldsOf:Record<'testimonials'|'faqs',{key:string;label:string;long?:boolean}[]>={
 testimonials:[{key:'quote',label:'Quote',long:true},{key:'location',label:'Location or role'},{key:'image',label:'Photo address (only with consent)'}],
 faqs:[{key:'body',label:'Answer',long:true}],
};
export default function ContentManager({backend,rights}:{backend:StudioBackend;rights:Rights}){
 const [kind,setKind]=useState<Kind>('testimonials');
 return <div className="vs-cms">
  <nav className="vs-cms-nav" aria-label="Content lists">
   {([['testimonials','Testimonials'],['faqs','FAQs'],['redirects','Redirects'],...(rights.manage?[['access','Who can edit']]:[])] as [Kind,string][]).map(([k,l])=><button key={k} type="button" aria-current={kind===k||undefined} onClick={()=>setKind(k)}>{l}</button>)}
   <a href="/admin/content/collections">Team, archive and partner logos <I n="external" s={12}/></a>
  </nav>
  <div className="vs-cms-body">{kind==='access'?<TeamAccess backend={backend}/>:kind==='redirects'?<Redirects backend={backend} rights={rights}/>:<Items key={kind} collection={kind} backend={backend} rights={rights}/>}</div>
 </div>;
}
function Items({collection,backend,rights}:{collection:'testimonials'|'faqs';backend:StudioBackend;rights:Rights}){
 const [rows,setRows]=useState<CollectionItem[]>([]);const [edit,setEdit]=useState<Partial<CollectionItem>|null>(null);const [msg,setMsg]=useState('');
 const load=useCallback(async()=>{try{setRows(await backend.collections.list(collection))}catch(e){setMsg(e instanceof Error?e.message:'Could not load.')}},[backend,collection]);
 useEffect(()=>{void load()},[load]);
 async function save(){if(!edit?.title?.trim()){setMsg(collection==='faqs'?'Enter the question.':'Enter the name.');return}
  try{await backend.collections.save({...edit,collection,title:edit.title.trim()} as CollectionItem);setEdit(null);setMsg('Saved.');await load()}catch(e){setMsg(e instanceof Error?e.message:'Could not save.')}}
 return <>
  <header className="vs-cms-head"><div><h2>{collection==='faqs'?'FAQs':'Testimonials'}</h2><p className="vs-muted">{collection==='faqs'?'Used by Accordion blocks set to “FAQ collection”.':'Used by Testimonials blocks set to “the website’s own list”. Only publish quotes you have consent to use.'}</p></div>
   <button type="button" className="vs-btn" onClick={()=>setEdit({title:'',data:{},status:'draft',sort:rows.length})}><I n="plus" s={14}/> Add</button></header>
  {msg&&<p className="vs-note" role="status">{msg}</p>}
  <table className="vs-table"><thead><tr><th>{collection==='faqs'?'Question':'Name'}</th><th>Status</th><th>Order</th><th><span className="vs-sr">Actions</span></th></tr></thead>
   <tbody>{rows.map(r=><tr key={r.id}><td>{r.title}<small className="vs-muted"> {String(r.data.body||r.data.quote||'').slice(0,80)}</small></td><td><span className={'vs-status vs-status--'+r.status}>{r.status==='published'&&r.publish_at>new Date().toISOString()?'scheduled':r.status}</span></td><td>{r.sort}</td>
    <td className="vs-row-actions"><button type="button" className="vs-btn-ghost vs-small" onClick={()=>setEdit(r)}>Edit</button>{rights.publish&&<button type="button" className="vs-btn-ghost vs-small danger" onClick={async()=>{if(window.confirm('Delete “'+r.title+'”?')){await backend.collections.remove(r.id);await load()}}}>Delete</button>}</td></tr>)}
    {!rows.length&&<tr><td colSpan={4} className="vs-muted">Nothing yet.</td></tr>}</tbody></table>
  {edit&&<div className="vs-modal" role="dialog" aria-modal="true" aria-label="Edit item"><div className="vs-modal-card">
   <h2>{edit.id?'Edit':'Add'} {collection==='faqs'?'question':'testimonial'}</h2>
   <label className="vs-field"><span>{collection==='faqs'?'Question':'Name'}</span><input className="vs-text" value={edit.title||''} maxLength={200} onChange={e=>setEdit({...edit,title:e.target.value})}/></label>
   {fieldsOf[collection].map(f=><label key={f.key} className="vs-field"><span>{f.label}</span>{f.long?<textarea className="vs-textarea" rows={4} value={String(edit.data?.[f.key]||'')} onChange={e=>setEdit({...edit,data:{...edit.data,[f.key]:e.target.value}})}/>:<input className="vs-text" value={String(edit.data?.[f.key]||'')} onChange={e=>setEdit({...edit,data:{...edit.data,[f.key]:e.target.value}})}/>}</label>)}
   <div className="vs-two"><label className="vs-field"><span>Order</span><input className="vs-text" type="number" value={edit.sort??0} onChange={e=>setEdit({...edit,sort:Number(e.target.value)||0})}/></label>
    <label className="vs-field"><span>Status</span><select className="vs-select" value={edit.status||'draft'} onChange={e=>setEdit({...edit,status:e.target.value as CollectionItem['status']})}><option value="draft">Draft (hidden)</option>{rights.publish&&<option value="published">Published</option>}</select></label></div>
   {edit.status==='published'&&<label className="vs-field"><span>Show from (leave as now to publish straight away)</span><input className="vs-text" type="datetime-local" value={(edit.publish_at||new Date().toISOString()).slice(0,16)} onChange={e=>setEdit({...edit,publish_at:new Date(e.target.value).toISOString()})}/></label>}
   <div className="vs-modal-actions"><button type="button" className="vs-btn-ghost" onClick={()=>setEdit(null)}>Cancel</button><button type="button" className="vs-btn vs-btn--primary" onClick={save}>Save</button></div>
  </div></div>}
 </>;
}
function Redirects({backend,rights}:{backend:StudioBackend;rights:Rights}){
 const [rows,setRows]=useState<Redirect[]>([]);const [form,setForm]=useState({from_path:'',to_path:'',code:301});const [msg,setMsg]=useState('');
 const load=useCallback(async()=>{try{setRows(await backend.redirects.list())}catch(e){setMsg(e instanceof Error?e.message:'Could not load.')}},[backend]);useEffect(()=>{void load()},[load]);
 async function add(){if(!/^\/[A-Za-z0-9._~/-]*$/.test(form.from_path)){setMsg('The old address must start with / and use letters, numbers, dots and dashes.');return}
  if(!(form.to_path.startsWith('/')||/^https:\/\/(www\.|portal\.|app\.)?landshopnigeria\.com/.test(form.to_path))){setMsg('Send visitors to a site path like /contact or a landshopnigeria.com address.');return}
  try{await backend.redirects.save(form);setForm({from_path:'',to_path:'',code:301});setMsg('Redirect added. It works within a minute.');await load()}catch(e){setMsg(e instanceof Error?e.message:'Could not save.')}}
 return <>
  <header className="vs-cms-head"><div><h2>Redirects</h2><p className="vs-muted">Send an old address to a new one. Permanent (301) tells search engines the page moved.</p></div></header>
  {msg&&<p className="vs-note" role="status">{msg}</p>}
  {rights.publish?<div className="vs-redirect-form"><input className="vs-text" aria-label="Old address" placeholder="/old-page" value={form.from_path} onChange={e=>setForm({...form,from_path:e.target.value.trim()})}/><span aria-hidden><I n="chevronRight" s={14}/></span><input className="vs-text" aria-label="New address" placeholder="/new-page" value={form.to_path} onChange={e=>setForm({...form,to_path:e.target.value.trim()})}/>
   <select className="vs-select" aria-label="Type" value={form.code} onChange={e=>setForm({...form,code:Number(e.target.value)})}><option value={301}>Permanent (301)</option><option value={302}>Temporary (302)</option></select><button type="button" className="vs-btn" onClick={add}>Add</button></div>:<p className="vs-muted">Only publishers can change redirects.</p>}
  <table className="vs-table"><thead><tr><th>Old address</th><th>New address</th><th>Type</th><th>On</th><th><span className="vs-sr">Actions</span></th></tr></thead><tbody>
   {rows.map(r=><tr key={r.id}><td><code>{r.from_path}</code></td><td><code>{r.to_path}</code></td><td>{r.code}</td><td><input type="checkbox" aria-label={'Redirect '+r.from_path+' active'} checked={r.active} disabled={!rights.publish} onChange={async e=>{await backend.redirects.save({...r,active:e.target.checked});await load()}}/></td>
    <td>{rights.publish&&<button type="button" className="vs-btn-ghost vs-small danger" onClick={async()=>{if(window.confirm('Delete the redirect from '+r.from_path+'?')){await backend.redirects.remove(r.id);await load()}}}>Delete</button>}</td></tr>)}
   {!rows.length&&<tr><td colSpan={5} className="vs-muted">No redirects yet.</td></tr>}</tbody></table>
 </>;
}

const AREAS:[string,string][]=[['globals','Global components'],['design','Design system (colours, fonts, buttons)'],['media','Media library'],['content','Testimonials and FAQs'],['redirects','Redirects']];
const describe=(scope:string[])=>!scope.length?'Everything':scope.map(x=>x.startsWith('/')?'Pages under '+x:AREAS.find(a=>a[0]===x)?.[1]||x).join(', ');
/** Owners give staff Visual Studio access: everything, or only some pages and areas. */
function TeamAccess({backend}:{backend:StudioBackend}){
 const [rows,setRows]=useState<Grant[]>([]);const [msg,setMsg]=useState('');
 const [email,setEmail]=useState('');const [perm,setPerm]=useState<Grant['permission']>('studio.edit');const [all,setAll]=useState(true);const [areas,setAreas]=useState<string[]>([]);const [paths,setPaths]=useState('');
 const load=useCallback(async()=>{try{setRows(await backend.access.list())}catch(e){setMsg(e instanceof Error?e.message:'Could not load.')}},[backend]);useEffect(()=>{void load()},[load]);
 async function give(){const routes=paths.split(/[\s,]+/).map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim())){setMsg('Enter the staff member’s email.');return}
  if(routes.some(r=>!/^\/[a-z0-9/-]{0,120}$/.test(r))){setMsg('Page addresses start with / and use lower-case words and dashes, for example /offers.');return}
  const scope=all?[]:[...areas,...routes];if(!all&&!scope.length){setMsg('Pick at least one page address or area, or choose Everything.');return}
  try{await backend.access.grant(email.trim(),perm,scope,true);setMsg('Access given to '+email.trim()+'.');setEmail('');setPaths('');setAreas([]);setAll(true);await load()}catch(e){const m=e instanceof Error?e.message:'';
   if(/No account uses this email/.test(m)&&backend.access.invite){try{setMsg('No account uses this email yet, so I am sending them an invitation…');setMsg(await backend.access.invite(email.trim(),perm,scope));setEmail('');setPaths('');setAreas([]);setAll(true);await load()}catch(e2){setMsg(e2 instanceof Error?e2.message:'Could not send the invitation.')}}
   else setMsg(m||'Could not give access.')}}
 return <>
  <header className="vs-cms-head"><div><h2>Who can edit the website</h2><p className="vs-muted">Owners can always edit and publish. Give a staff member access to everything, or only to some pages and areas. If the person has no account yet, they get an invitation email; once they accept, they can open Visual Studio.</p></div></header>
  {msg&&<p className="vs-note" role="status">{msg}</p>}
  <div className="vs-access-form">
   <label className="vs-field"><span>Staff email</span><input className="vs-text" type="email" value={email} placeholder="name@landshopnigeria.com" onChange={e=>setEmail(e.target.value)}/></label>
   <label className="vs-field"><span>What they can do</span><select className="vs-select" value={perm} onChange={e=>setPerm(e.target.value as Grant['permission'])}><option value="studio.edit">Edit drafts (an owner publishes)</option><option value="studio.publish">Edit and publish</option></select></label>
   <div className="vs-field"><span>Where</span>
    <label className="vs-check"><input type="radio" checked={all} onChange={()=>setAll(true)}/> Everything in Visual Studio</label>
    <label className="vs-check"><input type="radio" checked={!all} onChange={()=>setAll(false)}/> Only what I pick</label>
    {!all&&<div className="vs-access-pick">
     <label className="vs-field"><span>Pages (addresses, separated by commas)</span><input className="vs-text" value={paths} placeholder="/offers, /projects/famous-gardens" onChange={e=>setPaths(e.target.value)}/><small className="vs-muted">Covers Studio pages at or under each address, and sections placed on those pages.</small></label>
     {AREAS.map(([k,l])=><label key={k} className="vs-check"><input type="checkbox" checked={areas.includes(k)} onChange={e=>setAreas(a=>e.target.checked?[...a,k]:a.filter(x=>x!==k))}/> {l}</label>)}
    </div>}
   </div>
   <button type="button" className="vs-btn vs-btn--primary" onClick={give}>Give access</button>
  </div>
  <table className="vs-table"><thead><tr><th>Staff</th><th>Can</th><th>Where</th><th><span className="vs-sr">Actions</span></th></tr></thead><tbody>
   {rows.map(r=><tr key={r.user_id+r.permission}><td>{r.email}</td><td>{r.permission==='studio.publish'?'Edit and publish':'Edit drafts'}</td><td>{describe(r.scope)}</td>
    <td className="vs-row-actions"><button type="button" className="vs-btn-ghost vs-small danger" onClick={async()=>{if(!window.confirm('Remove '+r.email+'’s access?'))return;try{await backend.access.grant(r.email,r.permission,[],false);await load()}catch(e){setMsg(e instanceof Error?e.message:'Could not remove.')}}}>Remove</button></td></tr>)}
   {!rows.length&&<tr><td colSpan={4} className="vs-muted">Only owners have access right now.</td></tr>}</tbody></table>
 </>;
}
