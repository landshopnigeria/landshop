'use client';
import {useEffect,useState} from 'react';
import {customerDb,friendly} from './db';
import {day} from '../portal-types';
type Factor={id:string;friendly_name?:string;factor_type:string;status:string;created_at:string};
/** Account security: email status, password change, two-step verification (authenticator app) and signing out other devices. */
export default function SecurityPanel({email,emailVerified,lastSignIn}:{email:string;emailVerified:boolean;lastSignIn:string|null}){
 const [pw,setPw]=useState({a:'',b:''}),[pwMsg,setPwMsg]=useState<{ok:boolean;t:string}|null>(null),[busy,setBusy]=useState('');
 const [factors,setFactors]=useState<Factor[]|null>(null),[enroll,setEnroll]=useState<{id:string;qr:string;secret:string}|null>(null),[code,setCode]=useState(''),[mfaMsg,setMfaMsg]=useState<{ok:boolean;t:string}|null>(null);
 const [otherMsg,setOtherMsg]=useState('');
 const loadFactors=async()=>{const {data,error}=await customerDb().auth.mfa.listFactors();if(error){setMfaMsg({ok:false,t:friendly(error)});setFactors([]);return}setFactors((data?.all||[]) as Factor[])};
 useEffect(()=>{loadFactors()},[]);
 const changePw=async()=>{setPwMsg(null);
  if(pw.a.length<10||!/[A-Za-z]/.test(pw.a)||!/[0-9]/.test(pw.a)){setPwMsg({ok:false,t:'Use at least 10 characters with letters and numbers.'});return}
  if(pw.a!==pw.b){setPwMsg({ok:false,t:'The two passwords do not match.'});return}
  setBusy('pw');const {error}=await customerDb().auth.updateUser({password:pw.a});setBusy('');
  if(error){setPwMsg({ok:false,t:/reauth|recent/i.test(error.message)?'For your safety, sign out and sign in again, then change your password.':friendly(error)});return}
  setPw({a:'',b:''});setPwMsg({ok:true,t:'Password changed.'})};
 const startMfa=async()=>{setMfaMsg(null);setBusy('mfa');
  const {data,error}=await customerDb().auth.mfa.enroll({factorType:'totp',friendlyName:'Authenticator '+new Date().toISOString().slice(0,10)});setBusy('');
  if(error||!data){setMfaMsg({ok:false,t:friendly(error)});return}
  setEnroll({id:data.id,qr:data.totp.qr_code,secret:data.totp.secret})};
 const verifyMfa=async()=>{if(!enroll)return;setBusy('mfa');setMfaMsg(null);
  const db=customerDb();const ch=await db.auth.mfa.challenge({factorId:enroll.id});
  if(ch.error){setBusy('');setMfaMsg({ok:false,t:friendly(ch.error)});return}
  const v=await db.auth.mfa.verify({factorId:enroll.id,challengeId:ch.data.id,code:code.trim()});setBusy('');
  if(v.error){setMfaMsg({ok:false,t:'That code did not work. Check the time on your phone and try the newest code.'});return}
  setEnroll(null);setCode('');setMfaMsg({ok:true,t:'Two-step verification is on.'});loadFactors()};
 const cancelEnroll=async()=>{if(enroll)await customerDb().auth.mfa.unenroll({factorId:enroll.id});setEnroll(null);setCode('');loadFactors()};
 const removeFactor=async(id:string)=>{setBusy('mfa');const {error}=await customerDb().auth.mfa.unenroll({factorId:id});setBusy('');
  if(error){setMfaMsg({ok:false,t:/aal2|assurance/i.test(error.message)?'Sign in with your authenticator code first, then turn it off.':friendly(error)});return}
  setMfaMsg({ok:true,t:'Two-step verification removed.'});loadFactors()};
 const signOutOthers=async()=>{setBusy('others');const {error}=await customerDb().auth.signOut({scope:'others'});setBusy('');setOtherMsg(error?friendly(error):'All other devices are signed out.')};
 const verified=(factors||[]).filter(f=>f.status==='verified');
 return <section className="cp-security">
  <article className="cx-card"><h3>Sign-in details</h3><dl className="cx-profile">
   <div><dt>Email</dt><dd>{email} {emailVerified?<span className="cp-pill cp-ok">Verified</span>:<span className="cp-pill cp-warn">Not verified</span>}</dd></div>
   <div><dt>Last sign-in</dt><dd>{lastSignIn?new Date(lastSignIn).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'}):'—'}</dd></div></dl>
   {!emailVerified&&<p className="cp-alert warn">Open the confirmation email Landshop sent you to verify this address.</p>}</article>
  <article className="cx-card"><h3>Change password</h3><div className="cp-form-grid">
   <label>New password<input type="password" autoComplete="new-password" value={pw.a} onChange={e=>setPw({...pw,a:e.target.value})}/></label>
   <label>Repeat new password<input type="password" autoComplete="new-password" value={pw.b} onChange={e=>setPw({...pw,b:e.target.value})}/></label></div>
   {pwMsg&&<p className={pwMsg.ok?'cp-ok-line':'cp-error'} role="status">{pwMsg.t}</p>}
   <button type="button" className="cx-btn cx-btn-small" disabled={busy==='pw'||!pw.a} onClick={changePw}>{busy==='pw'?'Saving…':'Change password'}</button></article>
  <article className="cx-card"><h3>Two-step verification</h3>
   <p className="cx-muted">Add a code from an authenticator app (such as Google Authenticator or Microsoft Authenticator) to protect your account and payments.</p>
   {factors===null?<p className="cx-muted">Checking…</p>:verified.length?<ul className="cp-notes">{verified.map(f=><li key={f.id}><div><strong>{f.friendly_name||'Authenticator app'}</strong><small>Added {day(f.created_at)}</small></div><button type="button" className="cx-link" disabled={busy==='mfa'} onClick={()=>removeFactor(f.id)}>Turn off</button></li>)}</ul>
   :enroll?<div className="cp-mfa"><img src={enroll.qr} alt="Scan this QR code with your authenticator app" width={180} height={180}/><div><p>Scan the code, or enter this key: <code>{enroll.secret}</code></p>
     <label>6-digit code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
     <div className="cp-actions-row"><button type="button" className="cx-btn cx-btn-ghost cx-btn-small" onClick={cancelEnroll}>Cancel</button><button type="button" className="cx-btn cx-btn-small" disabled={code.length!==6||busy==='mfa'} onClick={verifyMfa}>{busy==='mfa'?'Checking…':'Turn on'}</button></div></div></div>
   :<button type="button" className="cx-btn cx-btn-small" disabled={busy==='mfa'} onClick={startMfa}>Set up two-step verification</button>}
   {mfaMsg&&<p className={mfaMsg.ok?'cp-ok-line':'cp-error'} role="status">{mfaMsg.t}</p>}</article>
  <article className="cx-card"><h3>Devices</h3><p className="cx-muted">If you signed in on a shared or lost device, sign it out here. This device stays signed in.</p>
   <button type="button" className="cx-btn cx-btn-small cx-btn-ghost" disabled={busy==='others'} onClick={signOutOthers}>{busy==='others'?'Signing out…':'Sign out all other devices'}</button>{otherMsg&&<p className="cp-ok-line" role="status">{otherMsg}</p>}</article>
 </section>;
}
