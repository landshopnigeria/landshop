'use client';
import {sessionUser} from '../../../../../../packages/shared/session-user';
import {useCallback,useEffect,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';

/** Owner round 7 (16 Dec 2026): manage the website archive carousel and partner logo band.
 * Rows live in landshop_site_media_items; files go to the public website bucket. */
const BUCKET='landshop-website-public';
const SITE='https://www.landshopnigeria.com';
const db=()=>createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true}});
type Row={id:string;kind:'image'|'video'|'youtube';url:string;caption:string;position:number;active:boolean};
const youtubeId=(u:string)=>u.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/)?.[1]||null;
const preview=(r:Row)=>r.kind==='youtube'?`https://i.ytimg.com/vi/${youtubeId(r.url)}/hqdefault.jpg`:r.url.startsWith('/')?SITE+r.url:r.url;

export default function CollectionManager({collection,title,hint}:{collection:'archive'|'partner_logos';title:string;hint:string}){
 const logos=collection==='partner_logos';
 const [rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[youtube,setYoutube]=useState(''),[caption,setCaption]=useState('');
 const load=useCallback(async()=>{const {data,error}=await db().from('landshop_site_media_items').select('id,kind,url,caption,position,active').eq('collection',collection).order('position').order('created_at');
  if(error)setMessage(/does not exist|schema cache|42P01|PGRST205/.test(error.message+' '+error.code)?'This list is not switched on yet: its database table still has to be added. The website shows its built-in archive photos until then.':'The list could not be loaded: '+error.message);else setRows((data||[]) as Row[])},[collection]);
 useEffect(()=>{void load()},[load]);
 const nextPos=()=>rows.reduce((m,r)=>Math.max(m,r.position),0)+10;
 async function run(task:()=>Promise<string|void>){setBusy(true);setMessage('');try{const done=await task();if(done)setMessage(done);await load()}catch(e){setMessage(e instanceof Error?e.message:'Something went wrong. Please try again.')}finally{setBusy(false)}}
 const upload=(files:FileList)=>run(async()=>{const client=db();const {data:{user}}=await sessionUser(client);if(!user)throw new Error('Please sign in again.');
  let pos=nextPos();let added=0;
  for(const f of Array.from(files)){
   const video=f.type.startsWith('video/');
   if(logos&&video)throw new Error('Partner logos must be images.');
   if(!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(f.type))throw new Error(f.name+' is not a supported file type.');
   const ext=f.type.split('/')[1].replace('jpeg','jpg');const path=user.id+'/'+crypto.randomUUID()+'.'+ext;
   const up=await client.storage.from(BUCKET).upload(path,f,{contentType:f.type,upsert:false});if(up.error)throw up.error;
   const url=client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
   const name=caption.trim()||f.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ');
   const {error}=await client.from('landshop_site_media_items').insert({collection,kind:video?'video':'image',url,caption:name.slice(0,300),position:pos});if(error)throw error;
   pos+=10;added++;
  }
  setCaption('');return added+(added===1?' item added.':' items added.')});
 const addYoutube=()=>run(async()=>{const url=youtube.trim();if(!youtubeId(url))throw new Error('Paste a YouTube link, for example https://www.youtube.com/watch?v=…');
  const {error}=await db().from('landshop_site_media_items').insert({collection,kind:'youtube',url,caption:caption.trim().slice(0,300),position:nextPos()});if(error)throw error;setYoutube('');setCaption('');return 'Video link added.'});
 const update=(r:Row,patch:Partial<Row>)=>run(async()=>{const {error}=await db().from('landshop_site_media_items').update(patch).eq('id',r.id);if(error)throw error});
 const remove=(r:Row)=>run(async()=>{if(!window.confirm('Remove this item from the website?'))return;const {error}=await db().from('landshop_site_media_items').delete().eq('id',r.id);if(error)throw error;return 'Removed.'});
 const move=(i:number,dir:-1|1)=>run(async()=>{const a=rows[i],b=rows[i+dir];if(!a||!b)return;const client=db();
  const pa=a.position===b.position?b.position+dir:b.position;
  const r1=await client.from('landshop_site_media_items').update({position:pa}).eq('id',a.id);if(r1.error)throw r1.error;
  const r2=await client.from('landshop_site_media_items').update({position:a.position}).eq('id',b.id);if(r2.error)throw r2.error});
 return <section className="cm-card" aria-labelledby={'cm-'+collection}>
  <div className="cm-head"><div><h2 id={'cm-'+collection}>{title}</h2><p>{hint}</p></div><span className="cm-count">{rows.filter(r=>r.active).length} showing</span></div>
  <div className="cm-add">
   <input className="cm-input" value={caption} onChange={e=>setCaption(e.target.value)} placeholder={logos?'Partner name (for screen readers)':'Caption (optional)'} maxLength={300} aria-label="Caption"/>
   <label className={'cm-btn'+(busy?' is-busy':'')}>{logos?'Upload logos':'Upload photos or videos'}<input type="file" multiple hidden disabled={busy} accept={logos?'image/png,image/webp,image/jpeg':'image/jpeg,image/png,image/webp,video/mp4,video/webm'} onChange={e=>{if(e.target.files?.length)void upload(e.target.files);e.target.value=''}}/></label>
   {!logos&&<div className="cm-yt"><input className="cm-input" value={youtube} onChange={e=>setYoutube(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" aria-label="YouTube link"/><button type="button" className="cm-btn cm-btn-ghost" disabled={busy||!youtube.trim()} onClick={()=>void addYoutube()}>Add YouTube link</button></div>}
  </div>
  {message&&<p className="cm-msg" role="status">{message}</p>}
  {rows.length?<ol className={'cm-list'+(logos?' is-logos':'')}>{rows.map((r,i)=><li key={r.id} className={r.active?'':'is-off'}>
   <div className="cm-thumb">{r.kind==='video'?<video src={preview(r)} muted preload="metadata"/>:<img src={preview(r)} alt=""/>}{r.kind!=='image'&&<span className="cm-tag">{r.kind==='youtube'?'YouTube':'Video'}</span>}</div>
   <input className="cm-input" defaultValue={r.caption} maxLength={300} aria-label="Caption" onBlur={e=>{if(e.target.value!==r.caption)void update(r,{caption:e.target.value})}}/>
   <div className="cm-actions">
    <button type="button" onClick={()=>void move(i,-1)} disabled={busy||i===0} aria-label="Move earlier">Up</button>
    <button type="button" onClick={()=>void move(i,1)} disabled={busy||i===rows.length-1} aria-label="Move later">Down</button>
    <button type="button" onClick={()=>void update(r,{active:!r.active})} disabled={busy}>{r.active?'Hide':'Show'}</button>
    <button type="button" className="cm-danger" onClick={()=>void remove(r)} disabled={busy}>Remove</button>
   </div>
  </li>)}</ol>:<p className="cm-empty">{logos?'No logos yet. The partner band stays hidden until you add one.':'Nothing here yet. The website shows its built-in archive photos until you add items.'}</p>}
 </section>;
}
