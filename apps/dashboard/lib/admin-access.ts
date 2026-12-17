import {boundedReadFetch} from '../../../packages/shared/bounded-read-fetch';
import {cache} from 'react';
import {createServerClient} from '@supabase/ssr';
import {cookies,headers} from 'next/headers';
import {redirect} from 'next/navigation';
const staffContext=cache(async()=>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw Error('Supabase configuration missing');
 const store=await cookies();
 const db=createServerClient(url,key,{global:{fetch:boundedReadFetch},cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},
  cookies:{getAll(){return store.getAll()},setAll(changes){try{changes.forEach(({name,value,options})=>store.set(name,value,options))}catch{}}}});
 const {data:{user},error}=await db.auth.getUser();
 if(error||!user)redirect('/staff/sign-in');
 const {data:members,membershipError}=await (async()=>{const q=await db.from('organization_members')
  .select('organization_id,role').eq('user_id',user.id).eq('status','active');
  return {data: q.data,membershipError:q.error}})();
 if(membershipError||!members?.length)redirect('/staff');
 const {data:verifiedManager,error:verificationError}=await db.rpc('landshop_is_management',{p_user:user.id}).abortSignal(AbortSignal.timeout(8000));
 const manager=!verificationError&&verifiedManager===true;
 const {data:organizations,error:orgError}=await db.from('organizations').select('id').eq('kind','landshop')
   .in('id',members.map(member=>member.organization_id));
 if(orgError||!organizations?.length)redirect('/staff');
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
