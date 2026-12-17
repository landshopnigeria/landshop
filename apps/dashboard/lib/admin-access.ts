import {boundedReadFetch} from '../../../packages/shared/bounded-read-fetch';
import {cache} from 'react';
import {createServerClient} from '@supabase/ssr';
import {cookies,headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {verifiedFromMiddleware} from './verified-session';
const staffContext=cache(async()=>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw Error('Supabase configuration missing');
 const store=await cookies();
 const db=createServerClient(url,key,{global:{fetch:boundedReadFetch},cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},
  cookies:{getAll(){return store.getAll()},setAll(changes){try{changes.forEach(({name,value,options})=>store.set(name,value,options))}catch{}}}});
 // Speed round (17 Dec 2026): reuse the middleware's verified identity and management check
 // when it is present (lib/verified-session.ts); otherwise verify again here, as before.
 const fromMiddleware=await verifiedFromMiddleware();
 let user:{id:string;email?:string|null};
 if(fromMiddleware?.management===true&&fromMiddleware.state==='active')user={id:fromMiddleware.id,email:fromMiddleware.email||null};
 else{
  const {data:{user:checked},error}=await db.auth.getUser();
  if(error||!checked)redirect('/staff/sign-in');
  user=checked;
 }
 // The middleware already read this request's Landshop memberships in the same round as its
 // checks; reuse them. Otherwise membership, organisations and the live management check run together.
 if(fromMiddleware?.management===true&&fromMiddleware.id===user.id&&fromMiddleware.landshopMembers){
  const members=fromMiddleware.landshopMembers;
  if(!members.length)redirect('/staff');
  const organizations=[...new Set(members.map(member=>member.organization_id))].map(id=>({id}));
  return {db,user,members,organizations,manager:true};
 }
 const [membersResult,organizationsResult,managementResult]=await Promise.all([
  db.from('organization_members').select('organization_id,role').eq('user_id',user.id).eq('status','active'),
  db.from('organizations').select('id').eq('kind','landshop'),
  fromMiddleware?.management===true&&fromMiddleware.id===user.id?Promise.resolve({data:true,error:null}):
   db.rpc('landshop_is_management',{p_user:user.id}).abortSignal(AbortSignal.timeout(8000))
 ]);
 const members=membersResult.data;
 if(membersResult.error||!members?.length)redirect('/staff');
 // Non-managers are not sent away here: invited staff may still open the pages their permissions allow (requireStaff).
 const manager=!managementResult.error&&managementResult.data===true;
 const memberOrganizations=new Set(members.map(member=>member.organization_id));
 const organizations=(organizationsResult.data||[]).filter(org=>memberOrganizations.has(org.id));
 if(organizationsResult.error||!organizations.length)redirect('/staff');
 return {db,user,members,organizations,manager};
});
/**
 * Delegated staff (invited with specific permissions, e.g. website only) may open the admin
 * pages their permissions map to. The path comes from the middleware-set request header and the
 * decision from the database (landshop_admin_route_allowed); data access stays under RLS.
 */
const delegatedAllowed=cache(async()=>{
 const {db}=await staffContext();
 const path=(await headers()).get('x-landshop-path')||'';
 if(!path.startsWith('/admin'))return false;
 const {data,error}=await db.rpc('landshop_admin_route_allowed',{p_path:path});
 return !error&&data===true;
});
async function requireStaff(roles:string[]){
 const {db,user,members,organizations,manager}=await staffContext();
 if(!manager){
  if(await delegatedAllowed())return {db,user,organizationIds:organizations.map(org=>org.id),delegated:true};
  redirect('/staff?access=management_required');
 }
 const managementRoles=['owner','ceo','founder','admin','technology_officer','technology_consultant'];
 const ownerOnly=roles.length===1&&roles[0]==='owner';
 // Explicit page roles and a live database verification are both required.
 // A requested title or an active membership alone cannot confer command access.
 // A verified owner is the enterprise super-administrator across every
 // Command Center module. Department roles remain restricted to their pages.
 const eligible=members.filter(member=>managementRoles.includes(member.role)&&
  (member.role==='owner'||(!ownerOnly&&roles.includes(member.role))));
 if(!eligible.length)redirect('/staff');
 const organizationIds=organizations.filter(org=>eligible.some(member=>member.organization_id===org.id)).map(org=>org.id);
 if(!organizationIds.length)redirect('/staff');
 return {db,user,organizationIds,delegated:false};
}
const cachedStaff=cache((roles:string)=>requireStaff(roles.split(',')));
export const requireLandshopStaff=(roles:string[])=>cachedStaff([...roles].sort().join(','));
