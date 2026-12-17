'use client';
import {useState} from 'react';
import {customerDb,friendly} from './db';
import {day,type PortalData} from '../portal-types';
type N=NonNullable<PortalData['notifications']>[number];
export default function NotificationsList({initial,onRead}:{initial:PortalData['notifications'];onRead:(unread:number)=>void}){
 const [items,setItems]=useState<N[]>(initial||[]),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 if(initial===null)return <section className="cx-card cx-empty cp-empty"><h3>Notifications are being switched on</h3><p>Important updates about your applications, payments and verification will appear here.</p></section>;
 const mark=async(ids:string[]|null)=>{setBusy(true);setErr('');
  const {error}=await customerDb().rpc('landshop_mark_notifications_read',{p_ids:ids});
  setBusy(false);if(error){setErr(friendly(error));return}
  const now=new Date().toISOString();const next=items.map(n=>!ids||ids.includes(n.id)?{...n,read_at:n.read_at||now}:n);setItems(next);onRead(next.filter(n=>!n.read_at).length)};
 const unread=items.filter(n=>!n.read_at).length;
 return <section className="cx-card"><div className="cx-card-head"><h3>Notifications</h3>{unread>0&&<button type="button" className="cx-btn cx-btn-small" disabled={busy} onClick={()=>mark(null)}>{busy?'Saving…':'Mark all as read'}</button>}</div>
  {err&&<p className="cp-error" role="alert">{err}</p>}
  {items.length?<ul className="cp-notes">{items.map(n=><li key={n.id} className={n.read_at?'':'unread'}>
   <div><strong>{n.title}</strong>{n.body&&<p>{n.body}</p>}<small>{day(n.created_at)}</small></div>
   <div className="cp-note-actions">{n.link&&<a className="cx-link" href={n.link} onClick={()=>!n.read_at&&mark([n.id])}>Open</a>}{!n.read_at&&<button type="button" className="cx-link" disabled={busy} onClick={()=>mark([n.id])}>Mark read</button>}</div></li>)}</ul>
  :<p className="cx-muted">No notifications yet.</p>}
 </section>;
}
