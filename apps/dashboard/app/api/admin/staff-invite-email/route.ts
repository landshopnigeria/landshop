import {NextRequest,NextResponse} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
/**
 * Sends a staff invitation email straight away (Postmark), right after the admin creates the
 * invitation. The database still records the invitation event for the automation history.
 * The caller must hold staff.invite, and the link must be a pending invitation for that email.
 * Server settings needed: LANDSHOP_POSTMARK_TRANSACTIONAL_TOKEN and LANDSHOP_POSTMARK_TRANSACTIONAL_FROM.
 */
export const dynamic='force-dynamic';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const mask=(e:string)=>e.replace(/^(.).*(@.*)$/,'$1***$2');
type Preview={email:string;full_name:string|null;role:string;access:string[];inviter:string;status:string;expires_at:string};
export async function POST(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return NextResponse.json({sent:false,error:'Supabase configuration missing'},{status:500});
 const body=await request.json().catch(()=>null) as {email?:string;url?:string}|null;
 const email=String(body?.email||'').trim().toLowerCase();const link=String(body?.url||'');
 const token=link.match(/^https:\/\/app\.landshopnigeria\.com\/staff\/invite\?token=([0-9a-f]{48})$/)?.[1];
 if(!token||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||email.length>254)return NextResponse.json({sent:false,error:'Invalid invitation'},{status:400});
 const store=await cookies();
 const db=createServerClient(url,key,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},cookies:{getAll(){return store.getAll()},setAll(){}}});
 const {data:{user}}=await db.auth.getUser();
 if(!user)return NextResponse.json({sent:false,error:'Sign in again'},{status:401});
 const allowed=await db.rpc('landshop_has_permission',{p_user:user.id,p_permission:'staff.invite'});
 if(allowed.error||allowed.data!==true)return NextResponse.json({sent:false,error:'Permission required: staff.invite'},{status:403});
 const {data:preview}=await db.rpc('landshop_staff_invite_preview',{p_token:token});
 const p=preview as Preview|null;
 if(!p||p.status!=='pending'||p.email!==mask(email))return NextResponse.json({sent:false,error:'This invitation is not pending for that email'},{status:409});
 const postmark=process.env.LANDSHOP_POSTMARK_TRANSACTIONAL_TOKEN,from=process.env.LANDSHOP_POSTMARK_TRANSACTIONAL_FROM;
 const missing=[!postmark&&'LANDSHOP_POSTMARK_TRANSACTIONAL_TOKEN',!from&&'LANDSHOP_POSTMARK_TRANSACTIONAL_FROM'].filter(Boolean);
 if(missing.length)return NextResponse.json({sent:false,missing});
 const expires=new Date(p.expires_at).toLocaleDateString('en-NG',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Lagos'});
 const hello=p.full_name?'Hello '+p.full_name.split(' ')[0]+',':'Hello,';
 const text=`${hello}\n\n${p.inviter} has invited you to join the Landshop team as ${p.role}, with access to: ${p.access.join(', ')}.\n\nOpen this link to accept. Sign in (or create your staff account) with this email address:\n${link}\n\nThe link works once and expires on ${expires}.\n\nLandshop Nigeria`;
 const html=`<div style="font-family:Arial,sans-serif;color:#1d2925;max-width:560px;margin:auto;padding:24px"><h2 style="color:#073f34;margin:0 0 16px">You are invited to the Landshop team</h2><p>${esc(hello)}</p><p>${esc(p.inviter)} has invited you to join Landshop as <strong>${esc(p.role)}</strong>, with access to:</p><ul>${p.access.map(a=>'<li>'+esc(a)+'</li>').join('')}</ul><p style="margin:28px 0"><a href="${esc(link)}" style="background:#f26b10;color:#fff;padding:14px 24px;border-radius:10px;text-decoration:none;font-weight:bold">Accept invitation</a></p><p style="font-size:13px;color:#555">Sign in, or create your staff account, with this email address (${esc(email)}). The link works once and expires on ${esc(expires)}.</p></div>`;
 try{
  const r=await fetch('https://api.postmarkapp.com/email',{method:'POST',headers:{'X-Postmark-Server-Token':postmark!,'Content-Type':'application/json',Accept:'application/json'},
   body:JSON.stringify({From:from,To:email,Subject:'Your Landshop team invitation',TextBody:text,HtmlBody:html,MessageStream:'outbound',Tag:'staff-invitation'}),signal:AbortSignal.timeout(10000)});
  const d=await r.json().catch(()=>({})) as {ErrorCode?:number;Message?:string};
  if(!r.ok||d.ErrorCode)return NextResponse.json({sent:false,error:'Email provider refused the message: '+String(d.Message||r.status).slice(0,160)});
  return NextResponse.json({sent:true});
 }catch{return NextResponse.json({sent:false,error:'Email provider did not answer'})}
}
