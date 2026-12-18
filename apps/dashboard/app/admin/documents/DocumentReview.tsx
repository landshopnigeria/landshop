'use client';
import {useState} from 'react';
import Link from '../../../components/IntentLink';
import {adminBrowserClient} from '../../../lib/admin-browser';
import {useRpc} from '../platform/useRpc';
import Feedback from '../platform/Feedback';
import {label} from '../platform/format';
type Row={id:string;user_id:string;name:string;document_type:string;file_name:string;mime_type:string;size_bytes:number;status:string;review_note:string|null;when:string};
export default function DocumentReview({rows,canReview}:{rows:Row[];canReview:boolean}){
 const rpc=useRpc();const [notes,setNotes]=useState<Record<string,string>>({}),[openErr,setOpenErr]=useState('');
 const open=async(r:Row)=>{setOpenErr('');const db=adminBrowserClient();
  const {data}=await db.from('customer_documents').select('object_path').eq('id',r.id).maybeSingle();
  const link=data?.object_path?await db.storage.from('landshop-customer-files').createSignedUrl(data.object_path,120):null;
  if(!link?.data?.signedUrl){setOpenErr('The file could not be opened. You may need the document review permission.');return}
  window.open(link.data.signedUrl,'_blank','noopener')};
 const decide=(r:Row,d:string)=>rpc.run(r.id+d,'landshop_admin_document_decision',{p_document:r.id,p_decision:d,p_note:(notes[r.id]||'').trim()||null},d==='verified'?'Document verified.':'Document rejected. The customer sees your reason.');
 return <section className="la-card">
  {openErr&&<p className="la-alert" role="alert">{openErr}</p>}<Feedback error={rpc.error} notice={rpc.notice}/>
  <div className="la-table-wrap"><table className="la-table"><thead><tr><th>Customer</th><th>Document</th><th>File</th><th>Uploaded</th><th>Status</th><th>Review</th></tr></thead><tbody>
   {rows.map(r=><tr key={r.id}><td><Link href={'/admin/customers/'+r.user_id}>{r.name}</Link></td><td>{label(r.document_type)}</td>
    <td><button type="button" className="la-row-link" onClick={()=>open(r)}>{r.file_name}</button><small>{(r.size_bytes/1048576).toFixed(1)} MB · {r.mime_type}</small></td><td>{r.when}</td>
    <td><span className={'la-pill la-pill-'+(r.status==='verified'?'verified':r.status==='rejected'?'rejected':'pending')}>{r.status==='submitted'?'Awaiting review':label(r.status)}</span>{r.review_note&&<small>{r.review_note}</small>}</td>
    <td>{canReview&&r.status==='submitted'?<div className="pf-row-form"><input aria-label="Note to the customer" placeholder="Reason if rejecting" value={notes[r.id]||''} onChange={e=>setNotes({...notes,[r.id]:e.target.value})}/>
     <button type="button" className="la-btn la-btn-green" disabled={!!rpc.busy} onClick={()=>decide(r,'verified')}>Verify</button>
     <button type="button" className="la-btn la-btn-danger" disabled={!!rpc.busy||(notes[r.id]||'').trim().length<10} onClick={()=>decide(r,'rejected')}>Reject</button></div>:'—'}</td></tr>)}
  </tbody></table></div></section>;
}
