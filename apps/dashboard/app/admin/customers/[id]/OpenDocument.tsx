'use client';
import {useState} from 'react';
/** Opens a customer's uploaded document through a short-lived signed link. */
export default function OpenDocument({kind,id}:{kind:'application'|'kyc';id:string}){
 const [busy,setBusy]=useState(false),[err,setErr]=useState('');
 async function open(){
  setBusy(true);setErr('');
  try{const res=await fetch(kind==='kyc'?'/api/admin/kyc/document':'/api/admin/application-document',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({documentId:id})});
   const out=await res.json().catch(()=>({}));if(!res.ok||!out.url)throw new Error(out.error||'Could not open the document');
   window.open(out.url,'_blank','noopener,noreferrer');
  }catch(e){setErr(e instanceof Error?e.message:'Could not open the document')}finally{setBusy(false)}
 }
 return <span className="la-doc-open"><button type="button" className="la-btn la-btn-ghost" onClick={()=>void open()} disabled={busy}>{busy?'Opening…':'Open'}</button>{err&&<small role="alert">{err}</small>}</span>;
}
