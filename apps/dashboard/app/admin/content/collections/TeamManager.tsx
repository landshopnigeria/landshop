'use client';
import {sessionUser} from '../../../../../../packages/shared/session-user';
import {useCallback,useEffect,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';

/** Owner round 8 (17 Dec 2026): edit the team shown on the About and Our team pages.
 * Rows live in landshop_site_team_members; photos go to the public website bucket. */
const BUCKET='landshop-website-public';
const SITE='https://www.landshopnigeria.com';
const db=()=>createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true}});
type Row={id:string;name:string;role:string;bio:string;photo_url:string|null;linkedin_url:string|null;x_url:string|null;instagram_url:string|null;position:number;active:boolean};
type Draft=Omit<Row,'id'|'position'|'active'>;
const empty:Draft={name:'',role:'',bio:'',photo_url:null,linkedin_url:null,x_url:null,instagram_url:null};
const checks:{key:'linkedin_url'|'x_url'|'instagram_url';label:string;re:RegExp;example:string}[]=[
 {key:'linkedin_url',label:'LinkedIn',re:/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9._\/%-]+\/?$/,example:'https://www.linkedin.com/in/name'},
 {key:'x_url',label:'X',re:/^https:\/\/(www\.)?(x|twitter)\.com\/[A-Za-z0-9_]{1,30}\/?$/,example:'https://x.com/name'},
 {key:'instagram_url',label:'Instagram',re:/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]{1,40}\/?$/,example:'https://www.instagram.com/name'}
];
const photo=(u:string|null)=>!u?null:u.startsWith('/')?SITE+u:u;

function Editor({initial,busy,onSave,onCancel,saveLabel}:{initial:Draft;busy:boolean;onSave:(d:Draft)=>void;onCancel?:()=>void;saveLabel:string}){
 const [d,setD]=useState<Draft>(initial),[err,setErr]=useState('');
 const [uploading,setUploading]=useState(false);
 const set=(k:keyof Draft,v:string)=>setD(x=>({...x,[k]:k==='name'||k==='role'||k==='bio'?v:(v.trim()||null)}));
 async function upload(f:File){
  setErr('');if(!['image/jpeg','image/png','image/webp'].includes(f.type)){setErr('Use a JPG, PNG or WebP photo.');return}
  if(f.size>8*1024*1024){setErr('The photo must be under 8 MB.');return}
  setUploading(true);
  try{const client=db();const {data:{user}}=await sessionUser(client);if(!user)throw new Error('Please sign in again.');
   const path=user.id+'/team-'+crypto.randomUUID()+'.'+f.type.split('/')[1].replace('jpeg','jpg');
   const up=await client.storage.from(BUCKET).upload(path,f,{contentType:f.type,upsert:false});if(up.error)throw up.error;
   setD(x=>({...x,photo_url:client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl}));
  }catch(e){setErr(e instanceof Error?e.message:'The photo could not be uploaded.')}finally{setUploading(false)}
 }
 function save(){
  if(!d.name.trim()||!d.role.trim()){setErr('Name and position are required.');return}
  for(const c of checks){const v=d[c.key];if(v&&!c.re.test(v)){setErr(c.label+' must be a full profile link, for example '+c.example);return}}
  setErr('');onSave({...d,name:d.name.trim(),role:d.role.trim(),bio:d.bio.trim()});
 }
 return <div className="tm-editor">
  <div className="tm-photo">{d.photo_url?<img src={photo(d.photo_url)!} alt=""/>:<span>No photo</span>}
   <label className={'cm-btn cm-btn-ghost'+(uploading?' is-busy':'')}>{uploading?'Uploading…':d.photo_url?'Change photo':'Upload photo'}<input type="file" hidden accept="image/jpeg,image/png,image/webp" disabled={uploading||busy} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value=''}}/></label>
   {d.photo_url&&<button type="button" className="tm-link" onClick={()=>setD(x=>({...x,photo_url:null}))}>Remove photo</button>}
  </div>
  <div className="tm-fields">
   <label>Name<input className="cm-input" value={d.name} maxLength={120} onChange={e=>set('name',e.target.value)} required/></label>
   <label>Position<input className="cm-input" value={d.role} maxLength={120} onChange={e=>set('role',e.target.value)} required/></label>
   <label className="tm-wide">Bio<textarea className="cm-input" rows={4} value={d.bio} maxLength={1200} onChange={e=>set('bio',e.target.value)}/></label>
   {checks.map(c=><label key={c.key}>{c.label} <small>(optional)</small><input className="cm-input" type="url" value={d[c.key]||''} placeholder={c.example} onChange={e=>set(c.key,e.target.value)}/></label>)}
   {err&&<p className="cm-msg tm-wide" role="alert">{err}</p>}
   <div className="tm-wide tm-buttons"><button type="button" className="cm-btn" disabled={busy||uploading} onClick={save}>{saveLabel}</button>{onCancel&&<button type="button" className="cm-btn cm-btn-ghost" onClick={onCancel}>Cancel</button>}</div>
  </div>
 </div>;
}

export default function TeamManager(){
 const [rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[editing,setEditing]=useState<string|null>(null),[adding,setAdding]=useState(false),[ready,setReady]=useState(true);
 const load=useCallback(async()=>{const {data,error}=await db().from('landshop_site_team_members').select('id,name,role,bio,photo_url,linkedin_url,x_url,instagram_url,position,active').order('position').order('created_at');
  if(error){const missing=/does not exist|schema cache|42P01|PGRST205/.test(error.message+' '+error.code);setReady(!missing);setMessage(missing?'Team editing is not switched on yet: its database table still has to be added. The website shows its placeholder team until then.':'The team could not be loaded: '+error.message)}
  else setRows((data||[]) as Row[])},[]);
 useEffect(()=>{void load()},[load]);
 async function run(task:()=>Promise<string|void>){setBusy(true);setMessage('');try{const done=await task();if(done)setMessage(done);await load()}catch(e){setMessage(e instanceof Error?e.message:'Something went wrong. Please try again.')}finally{setBusy(false)}}
 const nextPos=()=>rows.reduce((m,r)=>Math.max(m,r.position),0)+10;
 const add=(d:Draft)=>run(async()=>{const {error}=await db().from('landshop_site_team_members').insert({...d,position:nextPos()});if(error)throw error;setAdding(false);return d.name+' added.'});
 const save=(r:Row,d:Partial<Row>)=>run(async()=>{const {error}=await db().from('landshop_site_team_members').update(d).eq('id',r.id);if(error)throw error;setEditing(null);return 'Saved.'});
 const remove=(r:Row)=>run(async()=>{if(!window.confirm('Remove '+r.name+' from the website?'))return;const {error}=await db().from('landshop_site_team_members').delete().eq('id',r.id);if(error)throw error;return 'Removed.'});
 const move=(i:number,dir:-1|1)=>run(async()=>{const a=rows[i],b=rows[i+dir];if(!a||!b)return;const client=db();
  const pa=a.position===b.position?b.position+dir:b.position;
  const r1=await client.from('landshop_site_team_members').update({position:pa}).eq('id',a.id);if(r1.error)throw r1.error;
  const r2=await client.from('landshop_site_team_members').update({position:a.position}).eq('id',b.id);if(r2.error)throw r2.error});
 return <section className="cm-card" aria-labelledby="cm-team">
  <div className="cm-head"><div><h2 id="cm-team">Our team</h2><p>The people on the About and Our team pages: name, position, bio, photo and profile links. Square photos work best. Until you add someone here, the website shows its placeholder cards.</p></div><span className="cm-count">{rows.filter(r=>r.active).length} showing</span></div>
  {message&&<p className="cm-msg" role="status">{message}</p>}
  {ready&&(adding?<Editor initial={empty} busy={busy} onSave={d=>void add(d)} onCancel={()=>setAdding(false)} saveLabel="Add to website"/>
   :<div className="cm-add"><button type="button" className="cm-btn" onClick={()=>{setAdding(true);setEditing(null)}}>Add a team member</button></div>)}
  {rows.length?<ol className="tm-list">{rows.map((r,i)=><li key={r.id} className={r.active?'':'is-off'}>
   {editing===r.id?<Editor initial={r} busy={busy} onSave={d=>void save(r,d)} onCancel={()=>setEditing(null)} saveLabel="Save changes"/>
   :<div className="tm-row">
     <div className="tm-avatar">{r.photo_url?<img src={photo(r.photo_url)!} alt=""/>:<span aria-hidden="true">{r.name.slice(0,1)}</span>}</div>
     <div className="tm-text"><strong>{r.name}</strong><span>{r.role}</span></div>
     <div className="cm-actions">
      <button type="button" onClick={()=>{setEditing(r.id);setAdding(false)}} disabled={busy}>Edit</button>
      <button type="button" onClick={()=>void move(i,-1)} disabled={busy||i===0} aria-label={'Move '+r.name+' earlier'}>Up</button>
      <button type="button" onClick={()=>void move(i,1)} disabled={busy||i===rows.length-1} aria-label={'Move '+r.name+' later'}>Down</button>
      <button type="button" onClick={()=>void save(r,{active:!r.active})} disabled={busy}>{r.active?'Hide':'Show'}</button>
      <button type="button" className="cm-danger" onClick={()=>void remove(r)} disabled={busy}>Remove</button>
     </div>
    </div>}
  </li>)}</ol>:ready&&<p className="cm-empty">No team members yet. The website shows its placeholder cards until you add one.</p>}
 </section>;
}
