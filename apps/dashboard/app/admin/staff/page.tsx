import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import Unavailable from '../platform/Unavailable';
import StaffAccess from './StaffAccess';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Staff & invitations | Landshop admin'};
/**
 * Owner request 17 Dec 2026: invite staff by email and give each person exactly the access they need,
 * from one area (e.g. website photos only) to many. Everything is checked again in the database.
 */
export default async function Page(){
 const {db,organizationIds}=await requireLandshopStaff(MANAGEMENT);
 const [catalogue,invites,team,{perms},members,details]=await Promise.all([
  db.from('landshop_permissions').select('key,label,sensitive').order('key'),
  db.from('landshop_staff_invitations').select('id,email,full_name,role,permissions,studio_scope,status,expires_at,accepted_at,revoked_at,revoke_reason,created_at').order('created_at',{ascending:false}).limit(100),
  db.rpc('landshop_admin_delegated_staff'),
  myPermissions(db),
  db.from('organization_members').select('user_id,role,status').in('organization_id',organizationIds).eq('status','active').order('role').limit(200),
  db.from('landshop_staff_profiles').select('user_id,username,staff_number,kyc_state').limit(500)
 ]);
 const names=new Map((details.data||[]).map(x=>[x.user_id,x] as const));
 return <main className="la-page">
  <header className="la-page-head"><div><small>Team</small><h1>Staff & invitations</h1><p>Invite a team member by email and choose exactly what they can use: just the website, just photos, one queue, or many areas. They open the link, sign in with that email, and only see what you allowed.</p></div></header>
  {catalogue.error||invites.error?<Unavailable what="Staff invitations" error={(catalogue.error||invites.error)?.message}/>:
   <StaffAccess catalogue={catalogue.data||[]} invites={invites.data||[]} team={(team.data||[]) as never} mine={[...perms]} canInvite={perms.has('staff.invite')}/>}
  <section className="la-card"><div className="la-card-head"><h2>All team members</h2></div>
   {members.data?.length?<div className="la-table-wrap"><table className="la-table"><thead><tr><th>Name</th><th>Employee ID</th><th>Role</th><th>KYC</th></tr></thead><tbody>
    {members.data.map(m=><tr key={m.user_id}><td>{names.get(m.user_id)?.username||'Team member'}</td><td>{names.get(m.user_id)?.staff_number||'Pending'}</td><td>{m.role.replaceAll('_',' ')}</td><td>{names.get(m.user_id)?.kyc_state||'Not submitted'}</td></tr>)}
   </tbody></table></div>:<p className="la-note">No active team members are visible.</p>}
   <p className="la-note">Management roles (CEO, admin, technology officer) are still assigned by the owner from All accounts. <a href="/admin/workforce">Workforce: KYC, attendance and tasks →</a></p></section>
 </main>;
}
