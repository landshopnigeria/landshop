import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import Unavailable from '../platform/Unavailable';
import PermissionDesk from './PermissionDesk';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Permissions | Landshop admin'};
export default async function Page(){
 const {db,user}=await requireLandshopStaff(MANAGEMENT);
 const [catalogue,roles,overrides,team,{perms},owner]=await Promise.all([
  db.from('landshop_permissions').select('key,label,sensitive').order('key'),
  db.from('landshop_role_permissions').select('role,permission'),
  db.from('landshop_user_permissions').select('user_id,permission,granted,reason,expires_at,created_at').order('created_at',{ascending:false}),
  db.rpc('landshop_admin_team_directory'),
  myPermissions(db),
  db.from('organization_members').select('role').eq('user_id',user.id).eq('role','owner').eq('status','active').limit(1)
 ]);
 if(catalogue.error)return <main className="la-page"><Unavailable what="Permissions" error={catalogue.error.message}/></main>;
 return <main className="la-page">
  <header className="la-page-head"><div><small>Team</small><h1>Permissions</h1><p>Each role carries a set of permissions, checked by the database on every action. Grant or remove a single permission for one person when needed; every change is recorded with a reason.</p></div></header>
  <PermissionDesk catalogue={catalogue.data||[]} roles={roles.data||[]} overrides={overrides.data||[]} team={((team.data||[]) as {user_id:string;full_name:string;email:string;role:string}[]).map(t=>({user_id:t.user_id,full_name:t.full_name+' ('+t.email+')'}))} canEdit={perms.has('settings.permissions')} canEditRoles={perms.has('settings.permissions')&&!!owner.data?.length}/>
 </main>;
}
