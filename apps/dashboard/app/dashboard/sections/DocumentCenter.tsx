'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {customerDb,friendly} from './db';
import {day,statusLabel,type PortalData} from '../portal-types';
/**
 * Smart document upload: camera or file, preview, rotate/crop for photos, duplicate check (SHA-256),
 * live progress, retry and replace. Files go to the private landshop-customer-files bucket under the
 * customer's own folder; the database registers each file only after the upload is confirmed.
 */
type Doc=NonNullable<PortalData['documents']>[number];
const MAX=50*1024*1024;
const TYPES=[['passport_photo','Passport photograph (also your profile photo)'],['government_id','Government ID (NIN, passport, driver’s licence, voter’s card)'],['proof_of_address','Proof of address (utility bill, tenancy)'],['signature','Signature'],['receipt','Payment receipt'],['contract','Signed contract'],['other','Other supporting document']] as const;
const typeName=(t:string)=>(TYPES.find(x=>x[0]===t)?.[1]||t).replace(/ \(.*$/,'');
const OK_MIME=/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/;
const size=(b:number)=>b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
async function sha256(blob:Blob){const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function transform(file:File,rotate:number,square:boolean):Promise<Blob>{
 if(!file.type.startsWith('image/')||file.type.includes('heic')||file.type.includes('heif')||(!rotate&&!square))return file;
 const img=await createImageBitmap(file);
 let sw=img.width,sh=img.height,sx=0,sy=0;if(square){const s=Math.min(sw,sh);sx=(sw-s)/2;sy=(sh-s)/2;sw=sh=s}
 const scale=Math.min(1,2400/Math.max(sw,sh)),w=Math.round(sw*scale),h=Math.round(sh*scale),turn=rotate%180!==0;
 const c=document.createElement('canvas');c.width=turn?h:w;c.height=turn?w:h;const g=c.getContext('2d')!;
 g.translate(c.width/2,c.height/2);g.rotate(rotate*Math.PI/180);g.drawImage(img,sx,sy,sw,sh,-w/2,-h/2,w,h);
 return await new Promise<Blob>((ok,bad)=>c.toBlob(b=>b?ok(b):bad(Error('Could not process the photo')),'image/jpeg',.9));
}
export default function DocumentCenter({userId,initial,onPhoto}:{userId:string;initial:PortalData['documents'];onPhoto:(url:string)=>void}){
 const router=useRouter();
 const [docs,setDocs]=useState<Doc[]>(initial||[]);
 const [type,setType]=useState<string>('government_id'),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(''),[rotate,setRotate]=useState(0),[square,setSquare]=useState(false);
 const [replaces,setReplaces]=useState<Doc|null>(null),[progress,setProgress]=useState<number|null>(null),[err,setErr]=useState(''),[ok,setOk]=useState('');
 const pick=useRef<HTMLInputElement>(null),cam=useRef<HTMLInputElement>(null);
 if(initial===null)return <section className="cx-card cx-empty cp-empty"><h3>Document uploads are being switched on</h3><p>Until then, attach documents inside your application form or during KYC verification.</p></section>;
 const choose=(f:File|undefined)=>{setErr('');setOk('');if(!f)return;
  if(!OK_MIME.test(f.type)){setErr('Use a JPG, PNG, WEBP, HEIC photo or a PDF.');return}
  if(f.size>MAX){setErr('This file is '+size(f.size)+'. The limit is 50 MB.');return}
  setFile(f);setRotate(0);setSquare(type==='passport_photo');setPreview(f.type.startsWith('image/')&&!/hei[cf]/.test(f.type)?URL.createObjectURL(f):'')};
 const reset=()=>{setFile(null);setPreview('');setProgress(null);setReplaces(null);if(pick.current)pick.current.value='';if(cam.current)cam.current.value=''};
 const upload=async()=>{if(!file)return;setErr('');setOk('');setProgress(0);
  try{
   const db=customerDb();const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Authentication required');
   const blob=await transform(file,rotate,square);if(blob.size>MAX)throw Error('The processed file is over 50 MB.');
   const hash=await sha256(blob);
   if(docs.some(d=>d.status!=='replaced'&&(d as Doc&{sha256?:string}).sha256===hash))throw Error('You already uploaded this exact file');
   const mime=blob.type||file.type,ext=mime==='application/pdf'?'pdf':mime.split('/')[1].replace('jpeg','jpg');
   const folder=type==='passport_photo'?'avatar':'documents';
   const path=userId+'/'+folder+'/'+type+'-'+Date.now().toString(36)+'-'+hash.slice(0,8)+'.'+ext;
   await new Promise<void>((resolve,reject)=>{const x=new XMLHttpRequest();
    x.open('POST',process.env.NEXT_PUBLIC_SUPABASE_URL+'/storage/v1/object/landshop-customer-files/'+path.split('/').map(encodeURIComponent).join('/'));
    x.setRequestHeader('Authorization','Bearer '+session.access_token);x.setRequestHeader('apikey',process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
    x.setRequestHeader('x-upsert','false');x.setRequestHeader('Content-Type',mime);x.setRequestHeader('cache-control','max-age=3600');
    x.upload.onprogress=e=>{if(e.lengthComputable)setProgress(Math.round(e.loaded/e.total*100))};
    x.onload=()=>x.status<300?resolve():reject(Error(x.status===413?'The file is larger than the storage limit allows.':(()=>{try{return JSON.parse(x.responseText).message}catch{return 'Upload failed ('+x.status+')'}})()));
    x.onerror=()=>reject(Error('Failed to fetch'));x.send(blob)});
   const name=file.name.replace(/\.[^.]+$/,'')+'.'+ext;
   const {data:id,error}=await db.rpc('landshop_register_my_document',{p_type:type,p_path:path,p_name:name,p_mime:mime,p_size:blob.size,p_sha256:hash,p_replaces:replaces?.id||null});
   if(error){await db.storage.from('landshop-customer-files').remove([path]);throw error}
   const row:Doc={id:String(id),document_type:type,file_name:name,status:'submitted',size_bytes:blob.size,created_at:new Date().toISOString(),review_note:null,mime_type:mime};
   setDocs(d=>[row,...d.filter(x=>x.id!==replaces?.id)]);
   if(type==='passport_photo'){const s=await db.storage.from('landshop-customer-files').createSignedUrl(path,3600);if(s.data?.signedUrl)onPhoto(s.data.signedUrl)}
   setOk(replaces?'Document replaced. Landshop will review it.':'Uploaded. Landshop will review it.');reset();router.refresh();
  }catch(e){setProgress(null);setErr(friendly(e))}};
 const view=async(d:Doc)=>{setErr('');const {data:paths}=await customerDb().from('customer_documents').select('object_path').eq('id',d.id).maybeSingle();
  if(!paths?.object_path){setErr('This file could not be found.');return}
  const {data,error}=await customerDb().storage.from('landshop-customer-files').createSignedUrl(paths.object_path,300);
  if(error||!data){setErr(friendly(error));return}window.open(data.signedUrl,'_blank','noopener')};
 return <section className="cp-docs">
  <article className="cx-card"><h3>{replaces?'Replace '+typeName(replaces.document_type):'Upload a document'}</h3>
   <div className="cp-form-grid"><label>Document type<select value={type} disabled={!!replaces} onChange={e=>{setType(e.target.value);setSquare(e.target.value==='passport_photo')}}>{TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
   {!file?<div className="cp-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files[0])}}>
     <p><strong>Drag a file here</strong> or choose one. JPG, PNG, WEBP, HEIC or PDF, up to 50 MB.</p>
     <div className="cp-actions-row"><button type="button" className="cx-btn cx-btn-small" onClick={()=>cam.current?.click()}>Take a photo</button><button type="button" className="cx-btn cx-btn-small cx-btn-ghost" onClick={()=>pick.current?.click()}>Choose a file</button></div>
     <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e=>choose(e.target.files?.[0])}/>
     <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" hidden onChange={e=>choose(e.target.files?.[0])}/></div>
   :<div className="cp-preview">
     {preview?<div className="cp-preview-img"><img src={preview} alt="Preview of your upload" style={{transform:'rotate('+rotate+'deg)',aspectRatio:square?'1':undefined,objectFit:square?'cover':'contain'}}/></div>:<div className="cp-preview-file">{file.type==='application/pdf'?'PDF':'Photo'} · {file.name}</div>}
     <p className="cx-muted">{file.name} · {size(file.size)}</p>
     {preview&&<div className="cp-actions-row"><button type="button" className="cx-btn cx-btn-small cx-btn-ghost" disabled={progress!==null} onClick={()=>setRotate((rotate+90)%360)}>Rotate</button>
      <label className="cp-check"><input type="checkbox" checked={square} disabled={progress!==null} onChange={e=>setSquare(e.target.checked)}/>Crop to a square</label></div>}
     {progress!==null&&<div className="cp-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{width:progress+'%'}}/><span>{progress<100?progress+'%':'Checking…'}</span></div>}
     <div className="cp-actions-row"><button type="button" className="cx-btn cx-btn-ghost cx-btn-small" disabled={progress!==null&&!err} onClick={reset}>Cancel</button>
      <button type="button" className="cx-btn cx-btn-small" disabled={progress!==null&&!err} onClick={upload}>{err?'Try again':'Upload'}</button></div></div>}
   {err&&<p className="cp-error" role="alert">{err}</p>}{ok&&<p className="cp-ok-line" role="status">{ok}</p>}
   <p className="cx-muted">Your files are private. Only you and authorised Landshop reviewers can open them.</p></article>
  <article className="cx-card"><h3>My documents</h3>
   {docs.length?<div className="cp-table-wrap"><table className="cx-table"><thead><tr><th>Document</th><th>File</th><th>Uploaded</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
    {docs.map(d=><tr key={d.id}><td>{typeName(d.document_type)}</td><td>{d.file_name}<small className="cx-muted"> · {size(d.size_bytes)}</small></td><td>{day(d.created_at)}</td>
     <td><span className={'cp-pill cp-'+(d.status==='verified'?'ok':d.status==='rejected'?'bad':'neutral')}>{d.status==='submitted'?'Awaiting review':statusLabel[d.status]||d.status}</span>{d.review_note&&<small className="cp-note-line">{d.review_note}</small>}</td>
     <td className="cp-row-actions"><button type="button" className="cx-link" onClick={()=>view(d)}>View</button>{d.status!=='verified'&&<button type="button" className="cx-link" onClick={()=>{setReplaces(d);setType(d.document_type);setFile(null);window.scrollTo({top:0,behavior:'smooth'})}}>Replace</button>}</td></tr>)}
   </tbody></table></div>:<p className="cx-muted">No documents uploaded yet.</p>}
  </article>
 </section>;
}
