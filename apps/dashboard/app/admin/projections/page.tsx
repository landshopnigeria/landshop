import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import Unavailable from '../platform/Unavailable';
import AssumptionDesk from './AssumptionDesk';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Projection assumptions | Landshop admin'};
export default async function Page(){
 const {db,user}=await requireLandshopStaff(MANAGEMENT);
 const [sets,{perms}]=await Promise.all([
  db.from('projection_assumption_sets').select('id,name,category,annual_appreciation_pct,annual_income_yield_pct,source,risk_disclosure,effective_from,effective_to,status,approved_at,created_by,created_at').order('created_at',{ascending:false}),
  myPermissions(db)
 ]);
 return <main className="la-page">
  <header className="la-page-head"><div><small>Investments</small><h1>Projection assumptions</h1><p>Customers see projected values only for categories with an approved assumption set. Each set needs a stated source and risk disclosure, and a second authorised person must approve it. Nothing is approved yet, so customers currently see no projections.</p></div></header>
  {sets.error?<Unavailable what="Projection assumptions" error={sets.error.message}/>:<AssumptionDesk sets={sets.data||[]} me={user.id} canManage={perms.has('projections.manage')}/>}
 </main>;
}
