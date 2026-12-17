import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import Unavailable from '../platform/Unavailable';
import PermissionDesk from './PermissionDesk';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Permissions | Landshop admin'};
export default async function Page(){
 const {db}=await requireLandshopStaff(MANAGEMENT);
 const [catalogue,roles,overrides,team,{perms}]=await Promise.all([
  db.from('landshop_permissions').select('key,label,sensitive').order('key'),
  db.from('landshop_role_permissions').select('role,permission'),
  db.from('landshop_user_permissions').select('user_id,permission,granted,reason,expires_at,created_at').order('created_at',{ascending:false}),
  db.rpc('landshop_admin_reviewers'),
  myPermissions(db)
 ]);
 if(catalogue.error)return <main className="la-page"><Unavailable what="Permissions" error={catalogue.error.message}/></main>;
 return <main className="la-page">
  <header className="la-page-head"><div><small>Team</small><h1>Permissions</h1><p>Each role carries a set of permissions, checked by the database on every action. Grant or remove a single permission for one person when needed; every change is recorded with a reason.</p></div></header>
  <PermissionDesk catalogue={catalogue.data||[]} roles={roles.data||[]} overrides={overrides.data||[]} team={(team.data||[]) as {user_id:string;full_name:string}[]} canEdit={perms.has('settings.permissions')}/>
 </main>;
}
