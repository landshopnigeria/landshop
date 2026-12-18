'use client';
import {useState} from 'react';
import {useRpc} from '../platform/useRpc';
import Feedback from '../platform/Feedback';
import {date,label} from '../platform/format';
import AdminIcon from '../AdminIcon';
type P={key:string;label:string;sensitive:boolean};
export default function PermissionDesk({catalogue,roles,overrides,team,canEdit,canEditRoles=false}:{catalogue:P[];roles:{role:string;permission:string}[];overrides:{user_id:string;permission:string;granted:boolean;reason:string;expires_at:string|null;created_at:string}[];team:{user_id:string;full_name:string}[];canEdit:boolean;canEditRoles?:boolean}){
 const rpc=useRpc();const roleRpc=useRpc();const [roleWhy,setRoleWhy]=useState('');
 const flip=(role:string,perm:string,on:boolean)=>{if(roleWhy.trim().length<5){roleRpc.setError('Write a short reason (5 characters or more) before changing a role.');return}
  void roleRpc.run('r'+role+perm,'landshop_admin_set_role_permission',{p_role:role,p_permission:perm,p_granted:!on,p_reason:roleWhy.trim()},label(role)+(on?' can no longer: ':' can now: ')+(catalogue.find(c=>c.key===perm)?.label||perm)+'.')};const [f,setF]=useState({user:'',perm:'',granted:true,reason:'',expires:''});
 const roleNames=[...new Set(roles.map(r=>r.role))].sort();const has=new Set(roles.map(r=>r.role+'|'+r.permission));
 const name=(id:string)=>team.find(t=>t.user_id===id)?.full_name||'Team member';
 const save=async()=>{const ok=await rpc.run('save','landshop_admin_set_permission',{p_user:f.user,p_permission:f.perm,p_granted:f.granted,p_reason:f.reason.trim(),p_expires:f.expires?new Date(f.expires+'T23:59:59+01:00').toISOString():null},'Permission '+(f.granted?'granted':'removed')+' for '+name(f.user)+'.');if(ok!==null)setF({user:'',perm:'',granted:true,reason:'',expires:''})};
 return <>
  <section className="la-card"><div className="la-card-head"><h2>What each role can do</h2></div>
   <div className="la-table-wrap"><table className="la-table pf-matrix"><thead><tr><th>Permission</th>{roleNames.map(r=><th key={r}>{label(r)}</th>)}</tr></thead><tbody>
    {catalogue.map(p=><tr key={p.key}><td><strong>{p.label}</strong><small>{p.key}{p.sensitive?' · sensitive':''}</small></td>{roleNames.map(r=>{const on=has.has(r+'|'+p.key);const mark=on?<span role="img" aria-label="Yes" className="pf-yes"><AdminIcon name="check" size={16}/></span>:<span role="img" aria-label="No" className="pf-no"/>;
     return <td key={r} className="pf-cell">{canEditRoles&&r!=='owner'?<button type="button" className="pf-cell-btn" title={(on?'Remove from ':'Give to ')+label(r)} aria-pressed={on} aria-label={(on?'Remove ':'Give ')+p.label+(on?' from ':' to ')+label(r)} disabled={!!roleRpc.busy} onClick={()=>flip(r,p.key,on)} style={{background:'none',border:0,padding:4,cursor:'pointer'}}>{mark}</button>:mark}</td>})}</tr>)}
   </tbody></table></div>
   {canEditRoles?<div className="pf-form" style={{marginTop:12}}><label>Reason for role changes<input value={roleWhy} maxLength={500} onChange={e=>setRoleWhy(e.target.value)} placeholder="For example: sales team now handles inspections"/></label>
    <p className="la-note">Click a tick or an empty cell to change that role for everyone who holds it. Every change is recorded with your reason.</p><Feedback error={roleRpc.error} notice={roleRpc.notice}/></div>
   :<p className="la-note">Only an owner can change what a role can do for everyone. Use the form below to change one person.</p>}</section>
  <div className="la-grid-2">
   <section className="la-card"><div className="la-card-head"><h2>Individual changes</h2></div>
    {overrides.length?<ul className="la-plain pf-list">{overrides.map(o=><li key={o.user_id+o.permission}><strong>{name(o.user_id)}</strong> {o.granted?'can':'cannot'} {catalogue.find(c=>c.key===o.permission)?.label||o.permission}<small>{o.reason} · {date(o.created_at)}{o.expires_at?' · until '+date(o.expires_at):''}</small></li>)}</ul>:<p className="la-note">No individual changes. Everyone has their role’s permissions.</p>}</section>
   {canEdit?<section className="la-card"><div className="la-card-head"><h2>Grant or remove one permission</h2></div>
    <div className="pf-form">
     <label>Team member<select value={f.user} onChange={e=>setF({...f,user:e.target.value})}><option value="">Choose…</option>{team.map(t=><option key={t.user_id} value={t.user_id}>{t.full_name}</option>)}</select></label>
     <label>Permission<select value={f.perm} onChange={e=>setF({...f,perm:e.target.value})}><option value="">Choose…</option>{catalogue.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
     <label>Change<select value={f.granted?'1':'0'} onChange={e=>setF({...f,granted:e.target.value==='1'})}><option value="1">Allow</option><option value="0">Block (even if their role allows it)</option></select></label>
     <label>Expires (optional)<input type="date" value={f.expires} onChange={e=>setF({...f,expires:e.target.value})}/></label>
     <label>Reason<textarea rows={2} maxLength={500} value={f.reason} onChange={e=>setF({...f,reason:e.target.value})}/></label>
     <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='save'||!f.user||!f.perm||f.reason.trim().length<5} onClick={save}>{rpc.busy==='save'?'Saving…':'Save change'}</button>
    </div><Feedback error={rpc.error} notice={rpc.notice}/></section>
   :<section className="la-card"><p className="la-note">Only people with the “manage permissions” permission can change access.</p></section>}
  </div>
 </>;
}
