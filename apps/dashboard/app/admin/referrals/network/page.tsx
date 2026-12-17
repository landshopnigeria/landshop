import {requireLandshopStaff} from '../../../../lib/admin-access';
import {MANAGEMENT} from '../../platform/format';
import NetworkBrowser from './NetworkBrowser';
import {myPermissions} from '../../platform/permissions';
import '../../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Referral network | Landshop admin'};
export default async function Page(){
 const {db}=await requireLandshopStaff(MANAGEMENT);
 const [root,team,perm]=await Promise.all([
  db.rpc('landshop_admin_referral_children',{p_parent:null,p_limit:1}),
  db.rpc('landshop_admin_reviewers'),
  myPermissions(db)
 ]);
 const perms=perm.perms;
 return <main className="la-page">
  <header className="la-page-head"><div><small>Growth</small><h1>Referral network</h1><p>Every account holds one permanent code. LSP01 is Landshop Nigeria, LSP02 is reserved for the founder, and customers are numbered from LSP03 in the order they joined. Codes are never reused.</p></div></header>
  <NetworkBrowser ready={!root.error} error={root.error?.message||''} team={(team.data||[]) as {user_id:string;full_name:string}[]}
   can={{reassign:perms.has('referrals.reassign'),sensitive:perms.has('customers.view_sensitive'),founder:perms.has('settings.permissions')}}/>
 </main>;
}
