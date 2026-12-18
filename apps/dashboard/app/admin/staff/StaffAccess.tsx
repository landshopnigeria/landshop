'use client';
import {useState} from 'react';
import {useRpc} from '../platform/useRpc';
import Feedback from '../platform/Feedback';
import {date,label} from '../platform/format';
type P={key:string;label:string;sensitive:boolean};
type Invite={id:string;email:string;full_name:string|null;role:string;permissions:string[];studio_scope:string[];status:string;expires_at:string;accepted_at:string|null;revoked_at:string|null;revoke_reason:string|null;created_at:string};
type Member={user_id:string;full_name:string;email:string;role:string;status:string;permissions:string[];last_sign_in:string|null};
/** Ready-made access bundles. "Custom" lets the inviter tick any single permission. */
const PRESETS:{key:string;label:string;hint:string;role:string;perms:string[]}[]=[
 {key:'website',label:'Website editor (all of the website)',hint:'Pages and text, photos, archive, partner logos and the team section.',role:'social_media_manager',perms:['website.pages','website.media','website.team','studio.edit']},
 {key:'pages',label:'Website text and pages only',hint:'Can change words and layout on pages, nothing else.',role:'marketing',perms:['website.pages']},
 {key:'media',label:'Website photos only',hint:'Upload and arrange photos, archive and partner logos.',role:'marketing',perms:['website.media']},
 {key:'team',label:'Team section only',hint:'Edit leadership names, photos and bios.',role:'marketing',perms:['website.team']},
 {key:'publish',label:'Website editor who can publish',hint:'Everything in “Website editor” plus publishing Studio changes live.',role:'social_media_manager',perms:['website.pages','website.media','website.team','studio.edit','studio.publish']},
 {key:'support',label:'Customer service',hint:'Customers, support inbox, enquiries and comments.',role:'customer_service_manager',perms:['customers.view','support.manage','comments.moderate','applications.view']},
 {key:'applications',label:'Applications and KYC reviewer',hint:'Review applications, KYC and documents.',role:'operations',perms:['customers.view','applications.view','applications.decide','kyc.view','kyc.decide','documents.review']},
 {key:'finance',label:'Finance',hint:'Investments, payments and referral rewards.',role:'finance',perms:['customers.view','investments.view','payments.record','rewards.manage']},
 {key:'messages',label:'Messages and automation',hint:'Automatic emails, templates, newsletter and workflows.',role:'marketing',perms:['messages.manage','automation.manage']},
 {key:'custom',label:'Custom: choose each permission',hint:'Tick exactly what this person may do.',role:'staff',perms:[]}
];
const ROLES=['staff','marketing','social_media_manager','customer_service_manager','operations','finance','head_finance','legal','sales','surveyor','hr','hr_officer','department_manager','executive','security','intern','youth_corps','viewer'];
export default function StaffAccess({catalogue,invites,team,mine,canInvite}:{catalogue:P[];invites:Invite[];team:Member[];mine:string[];canInvite:boolean}){
 const rpc=useRpc();
 const [preset,setPreset]=useState('website');
 const [f,setF]=useState({email:'',name:'',role:'social_media_manager',perms:PRESETS[0].perms,scope:'',days:'7',note:''});
 const [link,setLink]=useState<{url:string;email:string;expires:string}|null>(null),[copied,setCopied]=useState(false),[mailed,setMailed]=useState('');
 const [revoke,setRevoke]=useState<Record<string,string>>({}),[editing,setEditing]=useState<string>(''),[edit,setEdit]=useState<string[]>([]),[why,setWhy]=useState('');
 const held=new Set(mine),name=(k:string)=>catalogue.find(c=>c.key===k)?.label||k;
 const pick=(k:string)=>{const p=PRESETS.find(x=>x.key===k)!;setPreset(k);setF({...f,role:p.role,perms:p.key==='custom'?f.perms:p.perms})};
 const toggle=(list:string[],k:string)=>list.includes(k)?list.filter(x=>x!==k):[...list,k];
 const groups=[...new Set(catalogue.map(c=>c.key.split('.')[0]))];
 const send=async()=>{setLink(null);setCopied(false);setMailed('');
  const scope=f.scope.split(',').map(s=>s.trim()).filter(Boolean);
  const r=await rpc.run<{url:string;expires_at:string}>('invite','landshop_admin_invite_staff',{p_email:f.email.trim(),p_full_name:f.name.trim(),p_role:f.role,p_permissions:f.perms,p_note:f.note.trim()||null,p_days:Number(f.days),p_studio_scope:scope},'Invitation created. Sending the email…');
  if(r){const email=f.email.trim();setLink({url:r.url,email,expires:r.expires_at});setF({...f,email:'',name:'',note:''});
   try{const res=await fetch('/api/admin/staff-invite-email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,url:r.url})});
    const d=await res.json().catch(()=>({})) as {sent?:boolean;missing?:string[];error?:string};
    setMailed(d.sent?'Invitation email sent to '+email+'. They click the button in the email, sign in or create their staff account with this email, and accept.'
     :d.missing?.length?'Email sending is not set up on the server yet ('+d.missing.join(', ')+'), so no email went out. Copy the link below or use Open in email.'
     :'The email could not be sent'+(d.error?': '+d.error:'')+'. Copy the link below or use Open in email.')}
   catch{setMailed('The email could not be sent. Copy the link below or use Open in email.')}}};
 const copy=async()=>{if(!link)return;try{await navigator.clipboard.writeText(link.url);setCopied(true)}catch{setCopied(false)}};
 const Perms=({value,onChange}:{value:string[];onChange:(v:string[])=>void})=><div className="pf-perm-groups">{groups.map(g=><fieldset key={g}><legend>{label(g)}</legend>
  {catalogue.filter(c=>c.key.startsWith(g+'.')).map(c=><label key={c.key} className="pf-check" title={held.has(c.key)?'':'You cannot grant access you do not have'}><input type="checkbox" disabled={!held.has(c.key)} checked={value.includes(c.key)} onChange={()=>onChange(toggle(value,c.key))}/>{c.label}{c.sensitive&&<small> (sensitive)</small>}</label>)}</fieldset>)}</div>;
 return <>
  {canInvite?<section className="la-card"><div className="la-card-head"><h2>Invite a team member</h2></div>
   <div className="pf-form pf-form-2">
    <label>Email address<input type="email" autoComplete="off" maxLength={254} value={f.email} onChange={e=>setF({...f,email:e.target.value})} placeholder="name@example.com"/></label>
    <label>Full name<input maxLength={120} value={f.name} onChange={e=>setF({...f,name:e.target.value})}/></label>
    <label className="pf-wide">What should they be able to do?<select value={preset} onChange={e=>pick(e.target.value)}>{PRESETS.map(p=><option key={p.key} value={p.key}>{p.label}</option>)}</select><small className="la-note">{PRESETS.find(p=>p.key===preset)?.hint}</small></label>
    <label>Job role<select value={f.role} onChange={e=>setF({...f,role:e.target.value})}>{ROLES.map(r=><option key={r} value={r}>{label(r)}</option>)}</select></label>
    <label>Link valid for<select value={f.days} onChange={e=>setF({...f,days:e.target.value})}>{['1','3','7','14','30'].map(d=><option key={d} value={d}>{d} day{d==='1'?'':'s'}</option>)}</select></label>
    {(f.perms.includes('studio.edit')||f.perms.includes('studio.publish'))&&<label className="pf-wide">Limit Visual Studio to (optional)<input value={f.scope} onChange={e=>setF({...f,scope:e.target.value})} placeholder="e.g. /offers, /projects, media  (leave empty for the whole website)"/></label>}
    <div className="pf-wide"><details open={preset==='custom'}><summary>Permissions included ({f.perms.length})</summary><Perms value={f.perms} onChange={v=>{setPreset('custom');setF({...f,perms:v})}}/></details></div>
    <label className="pf-wide">Message for the record (optional)<input maxLength={1000} value={f.note} onChange={e=>setF({...f,note:e.target.value})}/></label>
    <button type="button" className="la-btn la-btn-orange" disabled={rpc.busy==='invite'||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())||!f.perms.length} onClick={send}>{rpc.busy==='invite'?'Creating…':'Create invitation'}</button>
   </div>
   <Feedback error={rpc.error} notice={rpc.notice}/>
   {link&&<div className="la-confirm">{mailed&&<p role="status"><strong>{mailed}</strong></p>}<p><strong>Invitation link for {link.email}</strong> (valid until {date(link.expires)}, works once, only for that email):</p>
    <div className="pf-row-form"><input readOnly value={link.url} onFocus={e=>e.currentTarget.select()} aria-label="Invitation link"/><button type="button" className="la-btn la-btn-green" onClick={copy}>{copied?'Copied':'Copy link'}</button>
     <a className="la-btn la-btn-ghost" href={'mailto:'+encodeURIComponent(link.email)+'?subject='+encodeURIComponent('Your Landshop team invitation')+'&body='+encodeURIComponent('Hello,\n\nYou have been invited to the Landshop team workspace. Open this link and sign in with this email address:\n\n'+link.url+'\n\nThe link works once and expires on '+date(link.expires)+'.')}>Open in email</a></div>
    <p className="la-note">This link is shown once. If it is lost, create a new invitation; the old one is cancelled automatically.</p></div>}
  </section>:<section className="la-card"><p className="la-note">Inviting staff needs the “invite staff” permission.</p></section>}
  <section className="la-card"><div className="la-card-head"><h2>Invitations</h2></div>
   {invites.length?<div className="la-table-wrap"><table className="la-table"><thead><tr><th>Email</th><th>Role</th><th>Access</th><th>Status</th><th>Sent</th><th/></tr></thead><tbody>
    {invites.map(i=>{const expired=i.status==='pending'&&new Date(i.expires_at)<new Date();return <tr key={i.id}><td data-label="Person"><strong>{i.full_name||'—'}</strong><small>{i.email}</small></td><td data-label="Role">{label(i.role)}</td>
     <td data-label="Access"><small>{i.permissions.map(name).join(', ')}{i.studio_scope.length?' · Studio: '+i.studio_scope.join(', '):''}</small></td>
     <td data-label="Status"><span className={'la-pill la-pill-'+(i.status==='accepted'?'approved':i.status==='revoked'||expired?'rejected':'pending')}>{expired?'Expired':i.status==='accepted'?'Accepted '+date(i.accepted_at):label(i.status)}</span>{i.revoke_reason&&<small>{i.revoke_reason}</small>}</td><td data-label="Sent">{date(i.created_at)}</td>
     <td data-label="Action">{canInvite&&i.status==='pending'&&!expired&&<div className="pf-row-form"><input aria-label="Reason" placeholder="Reason (optional)" value={revoke[i.id]||''} onChange={e=>setRevoke({...revoke,[i.id]:e.target.value})}/><button type="button" className="la-btn la-btn-danger" disabled={!!rpc.busy} onClick={()=>rpc.run('rv'+i.id,'landshop_admin_revoke_staff_invite',{p_id:i.id,p_reason:revoke[i.id]||'Cancelled'},'Invitation cancelled. The link no longer works.')}>Cancel</button></div>}</td></tr>})}
   </tbody></table></div>:<p className="la-note">No invitations yet.</p>}</section>
  <section className="la-card"><div className="la-card-head"><h2>Team access</h2></div>
   {team.length?<ul className="la-plain pf-list">{team.map(m=><li key={m.user_id}><strong>{m.full_name}</strong> · {label(m.role)}{m.status!=='active'&&<span className="la-pill la-pill-rejected">{label(m.status)}</span>}
    <small>{m.email} · last sign-in {date(m.last_sign_in)} · {m.permissions.length?'Personal access: '+m.permissions.map(name).join(', '):'Role access only'}</small>
    {canInvite&&(editing===m.user_id?<div className="la-confirm"><Perms value={edit} onChange={setEdit}/><label>Reason<input value={why} maxLength={500} onChange={e=>setWhy(e.target.value)}/></label>
      <div className="pf-actions"><button type="button" className="la-btn la-btn-orange" disabled={!!rpc.busy||why.trim().length<5} onClick={async()=>{const ok=await rpc.run('ac'+m.user_id,'landshop_admin_set_staff_access',{p_user:m.user_id,p_permissions:edit,p_reason:why.trim()},'Access updated for '+m.full_name+'.');if(ok!==null){setEditing('');setWhy('')}}}>Save access</button><button type="button" className="la-btn la-btn-ghost" onClick={()=>setEditing('')}>Cancel</button></div></div>
     :<button type="button" className="la-btn la-btn-ghost" onClick={()=>{setEditing(m.user_id);setEdit(m.permissions);setWhy('')}}>Change access</button>)}</li>)}</ul>:<p className="la-note">No team members yet.</p>}</section>
 </>;
}
