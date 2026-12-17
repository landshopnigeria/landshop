'use client';
import {useEffect,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import {StaffAuthLogo} from '../StaffAuthShell';
/**
 * Staff invitation acceptance. The link carries a single-use token; the database checks that the
 * signed-in account uses the invited email, that the email is confirmed and that the link is valid.
 */
type Preview={email:string;full_name:string|null;role:string;access:string[];inviter:string;status:string;expires_at:string};
const db=()=>createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',secure:true,sameSite:'lax'}});
export default function AcceptInvite(){
 const [token,setToken]=useState(''),[preview,setPreview]=useState<Preview|null|undefined>(undefined),[signedIn,setSignedIn]=useState<string|null>(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[home,setHome]=useState('');
 useEffect(()=>{const t=new URLSearchParams(window.location.search).get('token')||'';setToken(t);
  if(!/^[0-9a-f]{48}$/.test(t)){setPreview(null);return}
  const c=db();
  c.rpc('landshop_staff_invite_preview',{p_token:t}).then(({data})=>setPreview((data as Preview)||null),()=>setPreview(null));
  c.auth.getUser().then(({data})=>setSignedIn(data.user?.email||null),()=>setSignedIn(null));
 },[]);
 const next=encodeURIComponent('/staff/invite?token='+token);
 const accept=async()=>{setBusy(true);setMsg('');
  const {data,error}=await db().rpc('landshop_accept_staff_invite',{p_token:token});
  setBusy(false);if(error){setMsg(error.message);return}
  setHome((data as {home?:string})?.home||'/admin')};
 const signOut=async()=>{await db().auth.signOut();setSignedIn(null)};
 return <section className="lsa-card signin" aria-labelledby="invite-title"><StaffAuthLogo/><p className="lsa-kicker">Landshop team</p>
  <h1 className="lsa-title" id="invite-title">You are <span>invited.</span></h1>
  {preview===undefined?<p>Checking your invitation…</p>
  :preview===null?<p role="alert">This invitation link is not valid. Ask the person who invited you for a new link.</p>
  :preview.status!=='pending'?<p role="alert">This invitation {preview.status==='expired'?'has expired':preview.status==='accepted'?'has already been used':'was cancelled'}. Ask {preview.inviter} for a new link.</p>
  :home?<div role="status"><p><strong>Welcome to the team.</strong> Your access is ready.</p><a className="lsa-submit" style={{textAlign:"center",lineHeight:"50px",textDecoration:"none"}} href={home}>Open my workspace</a></div>
  :<>
   <p>{preview.inviter} invited {preview.full_name||preview.email} to join Landshop as <strong>{preview.role}</strong>, with access to:</p>
   <ul>{preview.access.map(a=><li key={a}>{a}</li>)}</ul>
   <p style={{fontSize:13}}>The link is for <strong>{preview.email}</strong> and expires on {new Date(preview.expires_at).toLocaleDateString('en-NG',{day:'numeric',month:'long',year:'numeric'})}.</p>
   {signedIn?<>
     <p style={{fontSize:13}}>Signed in as {signedIn}.</p>
     <button type="button" className="lsa-submit" disabled={busy} onClick={accept}>{busy?'Accepting…':'Accept invitation'}</button>
     <button type="button" className="lsa-resend" onClick={signOut}>Use a different account</button></>
   :<>
     <a className="lsa-submit" style={{textAlign:"center",lineHeight:"50px",textDecoration:"none"}} href={"/staff/sign-in?next="+next}>Sign in to accept</a>
     <p style={{fontSize:13}}>New to Landshop? <a href="/staff/sign-up">Create your staff account</a> with the invited email, confirm it from your inbox, then open this invitation link again.</p></>}
   {msg&&<p role="alert">{msg}</p>}
  </>}
 </section>;
}
