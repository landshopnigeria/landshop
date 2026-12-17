'use client';
/**
 * Media library: upload (drag and drop or browse), folders, search, rename and move, delete,
 * alternative text, captions, focal point, crop and resize (saved as a new optimised WebP file,
 * the original is kept), and pick for use. "Website photos" are the images already on the site.
 */
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {websiteMediaLibrary} from '../../../../../packages/shared/website-media-library';
import type {StudioBackend,MediaItem} from './backend';
import I from './StudioIcon';

type Props={backend:StudioBackend;origin:string;onClose:()=>void;onPick?:(url:string,alt?:string)=>void;kind?:'image'|'video';inline?:boolean};
const IMG=['image/jpeg','image/png','image/webp','image/avif','image/gif'];const VID=['video/mp4','video/webm'];

export default function MediaManager({backend,origin,onClose,onPick,kind='image',inline}:Props){
 const [tab,setTab]=useState<'uploads'|'site'>('uploads');const [items,setItems]=useState<MediaItem[]>([]);const [busy,setBusy]=useState(false);const [msg,setMsg]=useState('');
 const [q,setQ]=useState('');const [folder,setFolder]=useState('');const [sel,setSel]=useState<Set<string>>(new Set());const [active,setActive]=useState<MediaItem|null>(null);const [drag,setDrag]=useState(false);
 const [cropping,setCropping]=useState(false);const fileRef=useRef<HTMLInputElement>(null);
 const refresh=useCallback(async()=>{setBusy(true);try{setItems(await backend.media.list())}catch(e){setMsg(e instanceof Error?e.message:'The library could not be loaded.')}finally{setBusy(false)}},[backend]);
 useEffect(()=>{void refresh()},[refresh]);
 useEffect(()=>{if(inline)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k)},[onClose,inline]);
 const site=useMemo<MediaItem[]>(()=>websiteMediaLibrary.map(p=>({path:p,url:p,name:p.split('/').pop()||p,folder:p.split('/').slice(1,-1).join('/'),alt:'',caption:'',focal_x:50,focal_y:50,deletable:false})),[]);
 const folders=useMemo(()=>Array.from(new Set(items.map(i=>i.folder).filter(Boolean))).sort(),[items]);
 const isVideo=(i:MediaItem)=>/\.(mp4|webm)$/i.test(i.path);
 const list=(tab==='site'?site:items).filter(i=>(kind==='video'?isVideo(i):!isVideo(i))||!onPick).filter(i=>!folder||i.folder===folder).filter(i=>(i.name+' '+i.alt+' '+i.caption+' '+i.folder).toLowerCase().includes(q.toLowerCase()));
 const src=(u:string)=>u.startsWith('/')?origin+u:u;

 async function upload(files:FileList|File[]){
  const ok=Array.from(files).filter(f=>(IMG.includes(f.type)&&f.size<=15e6)||(VID.includes(f.type)&&f.size<=50e6));const skipped=Array.from(files).length-ok.length;
  if(!ok.length){setMsg('Choose JPG, PNG, WebP or AVIF images under 15 MB, or MP4 videos under 50 MB.');return}
  setBusy(true);setMsg('Uploading '+ok.length+' file'+(ok.length>1?'s':'')+'…');
  try{for(const f of ok){
    // Large photos are resized to 2400px wide and saved as WebP before upload; the layout keeps its place.
    const {blob,name,width,height}=IMG.includes(f.type)&&f.type!=='image/gif'?await optimise(f,2400):{blob:f,name:f.name,width:null,height:null};
    const item=await backend.media.upload(blob,name,folder);
    if(width)await backend.media.saveMeta({path:item.path,alt:'',caption:'',focal_x:50,focal_y:50,width,height,folder});
   }
   await refresh();setTab('uploads');setMsg(ok.length+' uploaded.'+(skipped?' '+skipped+' skipped (type or size).':''));
  }catch(e){setMsg(e instanceof Error?e.message:'Upload failed.')}finally{setBusy(false)}
 }
 async function remove(paths:string[]){if(!paths.length||!window.confirm('Delete '+paths.length+' file'+(paths.length>1?'s':'')+'? Pages that still use them will show an empty image.'))return;
  setBusy(true);try{const n=await backend.media.remove(paths);setMsg(n+' deleted.');setSel(new Set());setActive(null);await refresh()}catch(e){setMsg(e instanceof Error?e.message:'Delete failed.')}finally{setBusy(false)}}
 async function saveActive(next:MediaItem){setActive(next);try{await backend.media.saveMeta({path:next.path,alt:next.alt,caption:next.caption,focal_x:next.focal_x,focal_y:next.focal_y,width:next.width??null,height:next.height??null,folder:next.folder});setItems(x=>x.map(i=>i.path===next.path?next:i));setMsg('Saved.')}catch(e){setMsg(e instanceof Error?e.message:'Could not save.')}}
 async function rename(item:MediaItem){const name=window.prompt('New file name (letters, numbers and dashes):',item.name.replace(/^[a-z0-9]+-/,''));if(!name)return;
  const ext=item.name.split('.').pop();const clean=name.toLowerCase().replace(/[^a-z0-9.-]+/g,'-').replace(/\.[a-z0-9]+$/,'');const to=(item.folder?item.folder+'/':'')+clean+'.'+ext;
  try{await backend.media.move(item.path,to);await refresh();setMsg('Renamed. Pages that used the old address still point to it: re-pick the image there.')}catch(e){setMsg(e instanceof Error?e.message:'Rename failed.')}}
 async function moveTo(paths:string[]){const f=window.prompt('Move to folder (for example: projects/famous-gardens). Leave empty for the top level.',folder);if(f===null)return;const clean=f.toLowerCase().replace(/[^a-z0-9/-]+/g,'-').replace(/^\/+|\/+$/g,'');
  setBusy(true);try{for(const p of paths){const it=items.find(i=>i.path===p);if(!it)continue;await backend.media.move(p,(clean?clean+'/':'')+it.name)}setSel(new Set());await refresh();setMsg('Moved.')}catch(e){setMsg(e instanceof Error?e.message:'Move failed.')}finally{setBusy(false)}}

 const body=<div className={'vs-media'+(inline?' vs-media--inline':'')} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(e.dataTransfer.files.length)void upload(e.dataTransfer.files)}}>
  <header className="vs-media-head">
   <div className="vs-tabs" role="tablist"><button role="tab" aria-selected={tab==='uploads'} onClick={()=>setTab('uploads')}>Library</button><button role="tab" aria-selected={tab==='site'} onClick={()=>setTab('site')}>Website photos</button></div>
   <label className="vs-search"><I n="search" s={14}/><input aria-label="Search media" placeholder="Search name, alt text or folder" value={q} onChange={e=>setQ(e.target.value)}/></label>
   {tab==='uploads'&&<select className="vs-select" aria-label="Folder" value={folder} onChange={e=>setFolder(e.target.value)}><option value="">All folders</option>{folders.map(f=><option key={f} value={f}>{f}</option>)}</select>}
   <button type="button" className="vs-btn" onClick={()=>fileRef.current?.click()} disabled={busy}><I n="upload" s={14}/> Upload</button>
   <input ref={fileRef} type="file" hidden multiple accept={[...IMG,...VID].join(',')} onChange={e=>{if(e.target.files)void upload(e.target.files);e.target.value=''}}/>
   {!inline&&<button type="button" className="vs-icon-btn" aria-label="Close media library" onClick={onClose}><I n="close"/></button>}
  </header>
  {msg&&<p className="vs-note" role="status">{msg}</p>}
  {sel.size>0&&<div className="vs-bulk"><span>{sel.size} selected</span><button type="button" className="vs-btn-ghost vs-small" onClick={()=>moveTo([...sel])}><I n="folder" s={14}/> Move</button><button type="button" className="vs-btn-ghost vs-small danger" onClick={()=>remove([...sel])}><I n="trash" s={14}/> Delete</button><button type="button" className="vs-btn-ghost vs-small" onClick={()=>setSel(new Set())}>Clear</button></div>}
  <div className="vs-media-main">
   <ul className="vs-media-grid" aria-busy={busy}>{list.map(i=><li key={i.path} className={(active?.path===i.path?'on ':'')+(sel.has(i.path)?'sel':'')}>
    <button type="button" className="vs-media-thumb" onClick={()=>setActive(i)} onDoubleClick={()=>onPick?.(i.url,i.alt)} aria-label={'Open '+i.name}>{isVideo(i)?<video src={src(i.url)} muted preload="metadata"/>:<img src={src(i.url)} alt={i.alt} loading="lazy" style={{objectPosition:i.focal_x+'% '+i.focal_y+'%'}}/>}</button>
    {i.deletable&&<label className="vs-media-check"><input type="checkbox" aria-label={'Select '+i.name} checked={sel.has(i.path)} onChange={()=>setSel(s=>{const n=new Set(s);if(n.has(i.path))n.delete(i.path);else n.add(i.path);return n})}/></label>}
    <span className="vs-media-name" title={i.path}>{i.name}</span>
   </li>)}
   {!list.length&&<li className="vs-media-empty">{busy?'Loading…':tab==='uploads'?'Drop images here or press Upload.':'Nothing matches.'}</li>}</ul>
   {active&&<aside className="vs-media-detail" aria-label="Selected file">
    <div className="vs-focal" onClick={e=>{if(!active.deletable)return;const r=(e.currentTarget as HTMLElement).getBoundingClientRect();void saveActive({...active,focal_x:Math.round((e.clientX-r.left)/r.width*100),focal_y:Math.round((e.clientY-r.top)/r.height*100)})}} title={active.deletable?'Click the most important point (focal point)':undefined}>
     {isVideo(active)?<video src={src(active.url)} controls/>:<img src={src(active.url)} alt={active.alt}/>}{active.deletable&&!isVideo(active)&&<span className="vs-focal-dot" style={{left:active.focal_x+'%',top:active.focal_y+'%'}}/>}
    </div>
    <p className="vs-muted vs-small-text">{active.path}{active.width?' · '+active.width+'×'+active.height:''}</p>
    {active.deletable&&<>
     <label className="vs-field"><span>Alternative text</span><input className="vs-text" value={active.alt} maxLength={300} onChange={e=>setActive({...active,alt:e.target.value})} onBlur={()=>void saveActive(active)} placeholder="Describe the picture"/></label>
     <label className="vs-field"><span>Caption</span><input className="vs-text" value={active.caption} maxLength={300} onChange={e=>setActive({...active,caption:e.target.value})} onBlur={()=>void saveActive(active)}/></label>
     <p className="vs-hint">Focal point {active.focal_x}% across, {active.focal_y}% down. Click the picture to change it; crops keep that point in view.</p>
     <div className="vs-quick"><button type="button" className="vs-btn-ghost vs-small" onClick={()=>rename(active)}>Rename</button><button type="button" className="vs-btn-ghost vs-small" onClick={()=>moveTo([active.path])}>Move</button>{!isVideo(active)&&<button type="button" className="vs-btn-ghost vs-small" onClick={()=>setCropping(true)}>Crop / resize</button>}<button type="button" className="vs-btn-ghost vs-small danger" onClick={()=>remove([active.path])}>Delete</button></div>
    </>}
    {onPick&&<button type="button" className="vs-btn vs-btn--primary vs-wide" onClick={()=>onPick(active.url,active.alt)}>Use this {isVideo(active)?'video':'image'}</button>}
   </aside>}
  </div>
  {cropping&&active&&<CropDialog item={active} src={src(active.url)} onClose={()=>setCropping(false)} onSave={async(blob,w,h)=>{setCropping(false);setBusy(true);try{const base=active.name.replace(/\.[a-z0-9]+$/i,'').replace(/^[a-z0-9]+-/,'');const it=await backend.media.upload(blob,base+'-'+w+'x'+h+'.webp',active.folder);await backend.media.saveMeta({path:it.path,alt:active.alt,caption:active.caption,focal_x:50,focal_y:50,width:w,height:h,folder:active.folder});await refresh();setMsg('Saved as a new file. The original is unchanged.')}catch(e){setMsg(e instanceof Error?e.message:'Could not save the crop.')}finally{setBusy(false)}}}/>}
 </div>;
 return inline?body:<div className="vs-modal" role="dialog" aria-modal="true" aria-label="Media library"><div className="vs-modal-card vs-modal-card--wide">{body}</div></div>;
}

async function loadImage(src:string){return new Promise<HTMLImageElement>((ok,bad)=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>ok(im);im.onerror=()=>bad(Error('The image could not be read for editing.'));im.src=src})}
async function optimise(f:File,maxW:number){
 const url=URL.createObjectURL(f);try{const im=await loadImage(url);const scale=Math.min(1,maxW/im.naturalWidth);const w=Math.round(im.naturalWidth*scale),h=Math.round(im.naturalHeight*scale);
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d')!.drawImage(im,0,0,w,h);
  const blob=await new Promise<Blob>((ok,bad)=>c.toBlob(b=>b?ok(b):bad(Error('Could not optimise the image')),'image/webp',0.85));
  return {blob,name:f.name.replace(/\.[a-z0-9]+$/i,'')+'.webp',width:w,height:h}}finally{URL.revokeObjectURL(url)}
}
function CropDialog({item,src,onClose,onSave}:{item:MediaItem;src:string;onClose:()=>void;onSave:(b:Blob,w:number,h:number)=>void}){
 const [ratio,setRatio]=useState('16:9');const [width,setWidth]=useState(1600);const [err,setErr]=useState('');const [preview,setPreview]=useState('');
 useEffect(()=>{let gone=false;(async()=>{try{const out=await crop();if(!gone)setPreview(URL.createObjectURL(out.blob))}catch(e){if(!gone)setErr(e instanceof Error?e.message:'Preview failed')}})();return()=>{gone=true}},[ratio,width]);// eslint-disable-line react-hooks/exhaustive-deps
 async function crop(){const im=await loadImage(src);const [rw,rh]=ratio==='original'?[im.naturalWidth,im.naturalHeight]:ratio.split(':').map(Number);const target=rw/rh;
  let cw=im.naturalWidth,ch=cw/target;if(ch>im.naturalHeight){ch=im.naturalHeight;cw=ch*target}
  const fx=item.focal_x/100*im.naturalWidth,fy=item.focal_y/100*im.naturalHeight;const sx=Math.max(0,Math.min(im.naturalWidth-cw,fx-cw/2)),sy=Math.max(0,Math.min(im.naturalHeight-ch,fy-ch/2));
  const w=Math.min(width,Math.round(cw)),h=Math.round(w/target);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d')!.drawImage(im,sx,sy,cw,ch,0,0,w,h);
  const blob=await new Promise<Blob>((ok,bad)=>c.toBlob(b=>b?ok(b):bad(Error('Could not create the image')),'image/webp',0.86));return {blob,w,h}}
 return <div className="vs-modal" role="dialog" aria-modal="true" aria-label="Crop and resize"><div className="vs-modal-card">
  <h2>Crop and resize</h2><p className="vs-hint">The crop keeps the focal point in view and is saved as a new WebP file.</p>
  <div className="vs-crop-preview">{preview?<img src={preview} alt="Crop preview"/>:<span>Preparing preview…</span>}</div>
  <div className="vs-row"><span className="vs-row-label">Shape</span><div className="vs-seg" role="group" aria-label="Crop shape">{['original','16:9','4:3','1:1','3:4','21:9'].map(r=><button type="button" key={r} aria-pressed={ratio===r} onClick={()=>setRatio(r)}>{r==='original'?'Original':r}</button>)}</div></div>
  <div className="vs-row"><span className="vs-row-label">Width</span><div className="vs-seg" role="group" aria-label="Output width">{[800,1200,1600,2400].map(w=><button type="button" key={w} aria-pressed={width===w} onClick={()=>setWidth(w)}>{w}px</button>)}</div></div>
  {err&&<p className="vs-error" role="alert">{err}</p>}
  <div className="vs-modal-actions"><button type="button" className="vs-btn-ghost" onClick={onClose}>Cancel</button><button type="button" className="vs-btn vs-btn--primary" onClick={async()=>{try{const o=await crop();onSave(o.blob,o.w,o.h)}catch(e){setErr(e instanceof Error?e.message:'Crop failed')}}}>Save as new image</button></div>
 </div></div>;
}
