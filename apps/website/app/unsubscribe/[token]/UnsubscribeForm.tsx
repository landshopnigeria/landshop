'use client';
import {useState} from 'react';
const OPTIONS=[['all','All marketing messages'],['email','Marketing emails only'],['sms','Marketing SMS only'],['whatsapp','Marketing WhatsApp only']] as const;
export default function UnsubscribeForm({token}:{token:string}){
 const [channel,setChannel]=useState<string>('all');
 const [state,setState]=useState<'idle'|'busy'|'done'|'error'>('idle');
 async function submit(e:React.FormEvent){
  e.preventDefault();setState('busy');
  const res=await fetch('/api/comm/unsubscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,channel})}).catch(()=>null);
  setState(res?.ok?'done':'error');
 }
 if(state==='done')return <div role="status" style={{marginTop:24,padding:'18px 20px',borderRadius:14,background:'#edf8f4',color:'#073f34'}}><strong>You are unsubscribed.</strong> It can take a few minutes for messages already on their way to stop. Changed your mind? Contact <a href="mailto:care@landshopnigeria.com">care@landshopnigeria.com</a>.</div>;
 return <form onSubmit={submit} style={{marginTop:24,display:'grid',gap:12}}>
  <fieldset style={{border:'1px solid #d7e6df',borderRadius:14,padding:'14px 18px',display:'grid',gap:10}}>
   <legend style={{padding:'0 6px',fontWeight:600,color:'#073f34'}}>Stop</legend>
   {OPTIONS.map(([v,l])=><label key={v} style={{display:'flex',gap:10,alignItems:'center',minHeight:32}}><input type="radio" name="channel" value={v} checked={channel===v} onChange={()=>setChannel(v)}/>{l}</label>)}
  </fieldset>
  {state==='error'&&<p role="alert" style={{color:'#b42318',margin:0}}>We could not update your preferences. The link may have expired. Please contact care@landshopnigeria.com.</p>}
  <button type="submit" disabled={state==='busy'} style={{minHeight:48,border:0,borderRadius:999,background:'#f26b10',color:'#fff',fontWeight:700,fontSize:15,cursor:'pointer'}}>{state==='busy'?'Saving…':'Unsubscribe'}</button>
 </form>;
}
