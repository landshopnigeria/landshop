'use client';
import {useState,useTransition} from 'react';
import {adminBrowserClient} from '../../../lib/admin-browser';
export default function CheckActions({id,decision}:{id:string;decision:'genuine'|'fake'|null}){
 const [value,setValue]=useState(decision);
 const [error,setError]=useState('');
 const [pending,start]=useTransition();
 const decide=(next:'genuine'|'fake'|null)=>start(async()=>{
  const previous=value;setValue(next);setError('');
  const {error}=await adminBrowserClient().rpc('landshop_admin_submission_review',{p_check:id,p_decision:next});
  if(error){setValue(previous);setError('Not saved. Try again.')}
 });
 return <div className="la-check-actions" aria-busy={pending}>
  {value?<><span className={'la-pill la-pill-'+(value==='fake'?'rejected':'approved')}>{value==='fake'?'Fake':'Genuine'}</span><button type="button" className="la-btn la-btn-ghost" onClick={()=>decide(null)} disabled={pending}>Undo</button></>:
  <><button type="button" className="la-btn la-btn-green" onClick={()=>decide('genuine')} disabled={pending}>Genuine</button><button type="button" className="la-btn la-btn-ghost" onClick={()=>decide('fake')} disabled={pending}>Fake</button></>}
  {error&&<small role="alert">{error}</small>}
 </div>;
}
