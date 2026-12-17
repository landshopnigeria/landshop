'use client';
import {sessionUser} from '../../../../../packages/shared/session-user';
import {useCallback,useEffect,useMemo,useState,type DragEvent} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import {websiteMediaLibrary} from '../../../../../packages/shared/website-media-library';

/**
 * Media library for the website editor (owner round 4, 16 Dec 2026).
 * "Website photos" are the photos already on the site. "Uploads" live in the
 * landshop-website-public bucket: upload one or many, delete one or many, pick one to use.
 */
const BUCKET='landshop-website-public';
const db=()=>createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true}});
type Item={key:string;url:string;name:string;folder:string;deletable:boolean};
const folderOf=(p:string)=>p.split('/').filter(Boolean).slice(0,-1).join(' / ')||'website';

export default function MediaLibrary({onClose,onPick,pickable,demo,origin}:{onClose:()=>void;onPick:(url:string)=>void;pickable:boolean;demo?:boolean;origin:string}){
 const [tab,setTab]=useState<'site'|'uploads'>('uploads'),[uploads,setUploads]=useState<Item[]>([]),[selected,setSelected]=useState<Set<string>>(new Set());
 const [query,setQuery]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[drag,setDrag]=useState(false),[chosen,setChosen]=useState<Item|null>(null);
 const site=useMemo<Item[]>(()=>websiteMediaLibrary.map(p=>({key:p,url:p,name:p.split('/').pop()||p,folder:folderOf(p),deletable:false})),[]);
 const refresh=useCallback(async()=>{if(demo)return;setBusy(true);try{
  const client=db();const top=await client.storage.from(BUCKET).list('',{limit:1000});if(top.error)throw top.error;
  const items:Item[]=[];
  for(const entry of top.data||[]){
   if(entry.id){items.push({key:entry.name,url:client.storage.from(BUCKET).getPublicUrl(entry.name).data.publicUrl,name:entry.name,folder:'uploads',deletable:true});continue}
   const inner=await client.storage.from(BUCKET).list(entry.name,{limit:1000,sortBy:{column:'created_at',order:'desc'}});
   for(const f of inner.data||[])if(f.id){const path=entry.name+'/'+f.name;items.push({key:path,url:client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,name:f.name,folder:'uploads',deletable:true})}
  }
  setUploads(items);
 }catch{setMessage('The uploads could not be listed. Check your connection and try again.')}finally{setBusy(false)}},[demo]);
 useEffect(()=>{void refresh()},[refresh]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[onClose]);
 async function upload(files:FileList|File[]){
  const list=Array.from(files).filter(f=>['image/jpeg','image/png','image/webp'].includes(f.type)&&f.size<=12*1024*1024);
  const skipped=Array.from(files).length-list.length;
  if(!list.length){setMessage('Choose JPG, PNG or WebP photos under 12 MB.');return}
  setBusy(true);setMessage('Uploading '+list.length+' photo'+(list.length>1?'s':'')+'…');
  try{
   if(demo){setUploads(u=>[...list.map(f=>({key:crypto.randomUUID(),url:URL.createObjectURL(f),name:f.name,folder:'uploads',deletable:true})),...u])}
   else{const client=db();const {data:{user}}=await sessionUser(client);if(!user)throw Error('Sign in again.');
    for(const f of list){const ext=f.type.split('/')[1].replace('jpeg','jpg');const path=user.id+'/'+crypto.randomUUID()+'.'+ext;const {error}=await client.storage.from(BUCKET).upload(path,f,{contentType:f.type,upsert:false});if(error)throw error}
    await refresh()}
   setTab('uploads');setMessage(list.length+' photo'+(list.length>1?'s':'')+' uploaded.'+(skipped?' '+skipped+' file'+(skipped>1?'s were':' was')+' skipped (not a photo or over 12 MB).':''));
  }catch(e){setMessage(e instanceof Error?e.message:'Upload failed.')}finally{setBusy(false)}
 }
 async function remove(keys:string[]){
  if(!keys.length)return;
  if(!window.confirm('Delete '+keys.length+' photo'+(keys.length>1?'s':'')+' from the library? Pages that use them will show a missing image.'))return;
  setBusy(true);setMessage('');
  try{
   if(demo){setUploads(u=>u.filter(x=>!keys.includes(x.key)));setMessage(keys.length+' deleted (preview only).')}
   else{const {data,error}=await db().storage.from(BUCKET).remove(keys);if(error)throw error;
    if(!data?.length)setMessage('Deleting needs a one-time permission on the photo storage. It is waiting for approval.');
    else setMessage(data.length+' photo'+(data.length>1?'s':'')+' deleted.');
    await refresh()}
   setSelected(new Set());
  }catch(e){setMessage(e instanceof Error?e.message:'Delete failed.')}finally{setBusy(false)}
 }
 const items=(tab==='site'?site:uploads).filter(x=>(x.name+' '+x.folder).toLowerCase().includes(query.toLowerCase()));
 const toggle=(k:string)=>setSelected(s=>{const n=new Set(s);if(n.has(k))n.delete(k);else n.add(k);return n});
 const src=(u:string)=>u.startsWith('/')?origin+u:u;
 const onDrop=(e:DragEvent)=>{e.preventDefault();setDrag(false);if(e.dataTransfer.files.length)void upload(e.dataTransfer.files)};
 return <div className="ml-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="ml-dialog" role="dialog" aria-modal="true" aria-labelledby="ml-title" onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={onDrop}>
   <header className="ml-head"><div><h2 id="ml-title">Media library</h2><p>{pickable?'Pick a photo to use, or upload new ones.':'Upload, find and delete photos.'}</p></div><button type="button" className="we-icon-btn" aria-label="Close media library" onClick={onClose}>×</button></header>
   <div className="ml-tools">
    <div className="we-tabs" role="tablist"><button role="tab" aria-selected={tab==='uploads'} onClick={()=>{setTab('uploads');setSelected(new Set())}}>Uploads ({uploads.length})</button><button role="tab" aria-selected={tab==='site'} onClick={()=>{setTab('site');setSelected(new Set())}}>Website photos ({site.length})</button></div>
    <input aria-label="Search photos" placeholder="Search photos…" value={query} onChange={e=>setQuery(e.target.value)}/>
    <label className="we-btn">Upload photos<input type="file" multiple accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{if(e.target.files)void upload(e.target.files);e.target.value=''}}/></label>
    {tab==='uploads'&&<><button type="button" className="we-btn we-btn-ghost" onClick={()=>setSelected(selected.size===items.length?new Set():new Set(items.map(x=>x.key)))} disabled={!items.length}>{selected.size===items.length&&items.length?'Clear selection':'Select all'}</button>
    <button type="button" className="we-btn we-btn-danger" disabled={!selected.size||busy} onClick={()=>void remove(Array.from(selected))}>Delete selected ({selected.size})</button></>}
   </div>
   {message&&<p className="ml-message" role="status">{message}</p>}
   <div className={'ml-grid'+(drag?' ml-drag':'')}>
    {tab==='uploads'&&!items.length&&<div className="ml-empty"><strong>Drop photos here</strong><span>or use Upload photos. You can upload many at once.</span></div>}
    {items.map(x=><figure key={x.key} className={(selected.has(x.key)?'on ':'')+(chosen?.key===x.key?'chosen':'')}>
     <button type="button" className="ml-img" onClick={()=>pickable?setChosen(x):x.deletable&&toggle(x.key)} onDoubleClick={()=>pickable&&onPick(x.url)} aria-label={(pickable?'Choose ':'Select ')+x.name}><img src={src(x.url)} alt="" loading="lazy"/></button>
     {x.deletable&&<input type="checkbox" className="ml-check" checked={selected.has(x.key)} onChange={()=>toggle(x.key)} aria-label={'Select '+x.name}/>}
     {x.deletable&&<button type="button" className="ml-trash" aria-label={'Delete '+x.name} onClick={()=>void remove([x.key])}>🗑</button>}
     <figcaption title={x.name}>{x.name}<small>{x.folder}</small></figcaption>
    </figure>)}
   </div>
   {pickable&&<footer className="ml-foot"><span>{chosen?chosen.name:'Select a photo'}</span><button type="button" className="we-btn" disabled={!chosen} onClick={()=>chosen&&onPick(chosen.url)}>Use this photo</button></footer>}
  </section>
 </div>;
}
