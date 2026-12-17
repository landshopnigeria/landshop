import {boundedReadFetch} from '../../../packages/shared/bounded-read-fetch';
import {cache} from 'react';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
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
  return {db,user,members,organizations};
 }
 const [membersResult,organizationsResult,managementResult]=await Promise.all([
  db.from('organization_members').select('organization_id,role').eq('user_id',user.id).eq('status','active'),
  db.from('organizations').select('id').eq('kind','landshop'),
  fromMiddleware?.management===true&&fromMiddleware.id===user.id?Promise.resolve({data:true,error:null}):
   db.rpc('landshop_is_management',{p_user:user.id}).abortSignal(AbortSignal.timeout(8000))
 ]);
 const members=membersResult.data;
 if(membersResult.error||!members?.length)redirect('/staff');
 if(managementResult.error||managementResult.data!==true)redirect('/staff');
 const memberOrganizations=new Set(members.map(member=>member.organization_id));
 const organizations=(organizationsResult.data||[]).filter(org=>memberOrganizations.has(org.id));
 if(organizationsResult.error||!organizations.length)redirect('/staff');
 return {db,user,members,organizations};
});
async function requireStaff(roles:string[]){
 const {db,user,members,organizations}=await staffContext();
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
 return {db,user,organizationIds};
}
const cachedStaff=cache((roles:string)=>requireStaff(roles.split(',')));
export const requireLandshopStaff=(roles:string[])=>cachedStaff([...roles].sort().join(','));
