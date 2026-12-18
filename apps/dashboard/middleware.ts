import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {middlewareProof,VERIFIED_HEADERS} from './lib/verified-session';

function privateRedirect(request:NextRequest,path:string){
 const redirect=NextResponse.redirect(new URL(path,request.url));
 redirect.headers.set('Cache-Control','private, no-store, max-age=0');
 return redirect;
}

export async function middleware(request: NextRequest) {
 // A browser can never supply the verified identity headers pages trust (see lib/verified-session.ts).
 for(const name of VERIFIED_HEADERS)request.headers.delete(name);
 // Trusted path for server pages (delegated admin access). Always overwritten, never taken from the client.
 request.headers.set('x-landshop-path',request.nextUrl.pathname);
 // Public staff sign-in, registration, legal pages and callback run their own
 // auth flow. Keep getUser() and authorization on every protected route.
 if(['/', '/staff/sign-in', '/staff/sign-up', '/staff/terms', '/staff/privacy',
     '/auth/callback', '/account-unavailable', '/api/release-health', '/api/comm/track', '/staff/invite'].includes(request.nextUrl.pathname))
  return NextResponse.next({request});
 // Reject anonymous browser requests before any RSC rendering or Auth RPC.
 // A cookie name only decides whether to perform deeper Auth validation; it
 // never authorizes access. Valid sessions still require getUser() and role checks.
 const protectedPath=request.nextUrl.pathname;
 const privateStaff=protectedPath==='/staff'||protectedPath.startsWith('/staff/');
 const privateCustomer=protectedPath==='/dashboard'||protectedPath.startsWith('/dashboard/');
 const privateManagement=protectedPath==='/admin'||protectedPath.startsWith('/admin/');
 const potentialSession=request.cookies.getAll().some(({name})=>
  /^sb-[a-z0-9-]+-auth-token(?:\.[0-9]+)?$/i.test(name));
 if((privateStaff||privateCustomer||privateManagement)&&!potentialSession){
  if(privateCustomer)return privateRedirect(request,'https://portal.landshopnigeria.com/');
  if(privateManagement)return privateRedirect(request,'/staff/sign-in?next='+encodeURIComponent(protectedPath+request.nextUrl.search));
  return privateRedirect(request,'/staff/sign-in');
 }
 // Provider callbacks authenticate at their own handlers (Basic/HMAC). Do not
 // depend on an unrelated browser session or Supabase Auth network lookup.
 if(request.nextUrl.pathname.startsWith('/api/communications/webhooks/'))return NextResponse.next();
 let response = NextResponse.next({request});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key){
  if(privateCustomer)return privateRedirect(request,'https://portal.landshopnigeria.com/');
  if(privateManagement)return privateRedirect(request,'/staff/sign-in?next='+encodeURIComponent(protectedPath+request.nextUrl.search));
  if(privateStaff)return privateRedirect(request,'/staff/sign-in');
  return response;
 }

 const supabase=createServerClient(url,key,{
  cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},
  cookies:{
   getAll(){return request.cookies.getAll()},
   setAll(changes){
    changes.forEach(({name,value})=>request.cookies.set(name,value));
    response=NextResponse.next({request});
    changes.forEach(({name,value,options})=>response.cookies.set(name,value,options));
    response.headers.set('Cache-Control','private, no-store');
   }
  }
 });
 // Admin speed (18 Dec 2026): the identity check (getUser, a trip to Supabase Auth) and the account/permission
 // reads used to run one after the other on every click. They now run at the same time. The reads use the
 // user id inside the session token; their results are used ONLY if getUser confirms that same user,
 // otherwise they are read again for the verified user. getUser stays the source of truth.
 const {data:{session}}=await supabase.auth.getSession();
 const claimed=userIdFromToken(session?.access_token);
 const reads=(id:string)=>Promise.all([
  supabase.rpc('landshop_my_account_state'),
  privateManagement?supabase.rpc('landshop_is_management',{p_user:id}):Promise.resolve(null),
  privateManagement?supabase.from('organization_members').select('organization_id,role').eq('user_id',id).eq('status','active'):Promise.resolve(null),
  privateManagement?supabase.from('organizations').select('id').eq('kind','landshop'):Promise.resolve(null)
 ]);
 const early=claimed?reads(claimed):null;
 early?.catch(()=>null);
 const {data:{user},error}=await supabase.auth.getUser();
 let verified:{state:string;management:boolean}|null=null;
 // Guard entire private sections before Server Component streaming starts.
 // Otherwise an anonymous RSC redirect can become HTTP 200 with a client-side
 // refresh, leaving guest auth smoke tests and intermediaries with a false 200.
 // The individual pages still validate their user, organization and role.
 if(error||!user){
  const path=request.nextUrl.pathname;
  if(path==='/staff'||path.startsWith('/staff/'))
   return privateRedirect(request,'/staff/sign-in');
  if(path==='/dashboard'||path.startsWith('/dashboard/'))
   return privateRedirect(request,'https://portal.landshopnigeria.com/');
 }
 if(user){
  // Speed round: the account state and management checks run at the same time, not one after the other.
  // For /admin the Landshop memberships are read in the same round, so the page needs no extra trip.
  const [{data:state,error:stateError},managementCheck,membersCheck,organizationsCheck]=
   early&&claimed===user.id?await early.catch(()=>reads(user.id)):await reads(user.id);
  // Suspended or removed accounts: landshop_my_account_state (read in the same round as getUser) must be 'active'.
  if(stateError||state!=='active')return privateRedirect(request,'/account-unavailable');
  verified={state:String(state),management:managementCheck?.error==null&&managementCheck?.data===true};
  // Hand the verified result to the page so it does not repeat the same checks.
  request.headers.set('x-ls-mw-proof',middlewareProof());
  request.headers.set('x-ls-verified-user',user.id);
  request.headers.set('x-ls-verified-email',encodeURIComponent(user.email||''));
  request.headers.set('x-ls-verified-state',verified.state);
  request.headers.set('x-ls-verified-management',verified.management?'1':'0');
  if(membersCheck&&organizationsCheck&&!membersCheck.error&&!organizationsCheck.error){
   const landshop=new Set((organizationsCheck.data||[]).map(org=>org.id));
   request.headers.set('x-ls-verified-members',encodeURIComponent(JSON.stringify((membersCheck.data||[]).filter(member=>landshop.has(member.organization_id)))));
  }
  response=withRequestHeaders(response,request);
 }
 if(request.nextUrl.pathname==='/admin'||request.nextUrl.pathname.startsWith('/admin/')){
  if(error||!user)return privateRedirect(request,'/staff/sign-in?next='+encodeURIComponent(request.nextUrl.pathname+request.nextUrl.search));
  let manager=verified?.management===true;
  // Management passes everywhere; invited staff pass only on pages their permissions open (checked in the database).
  if(!manager){const routed=await supabase.rpc('landshop_admin_route_allowed',{p_path:request.nextUrl.pathname});manager=!routed.error&&routed.data===true}
  if(manager!==true){
   // This evidence page separately authorizes verified staff uploads and manager reviews.
   if(request.nextUrl.pathname!=='/admin/properties/project-media')
    return privateRedirect(request,'/staff?access=management_required');
  }
  response.headers.set('Cache-Control','private, no-store');
 }
 return response;
}

// Rebuild the pass-through response with the verified request headers while keeping any
// refreshed session cookies and cache headers the Supabase client already put on it.
function withRequestHeaders(previous:NextResponse,request:NextRequest){
 const next=NextResponse.next({request:{headers:request.headers}});
 previous.cookies.getAll().forEach(cookie=>next.cookies.set(cookie));
 previous.headers.forEach((value,key)=>{if(key.toLowerCase()==='cache-control')next.headers.set(key,value)});
 return next;
}

export const config={runtime:'nodejs',matcher:['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']};

// The "sub" (user id) inside a Supabase access token. Not trusted on its own: only used to start reads early,
// and those results are kept only when supabase.auth.getUser() returns the same id.
function userIdFromToken(token?:string|null){
 try{
  const part=token?.split('.')[1];if(!part)return null;
  const json=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=')));
  return typeof json.sub==='string'&&/^[0-9a-f-]{36}$/i.test(json.sub)?json.sub:null;
 }catch{return null}
}
