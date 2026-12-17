import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import ExportDesk from './ExportDesk';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Exports | Landshop admin'};
export default async function Page(){
 const {db}=await requireLandshopStaff(MANAGEMENT);
 const {perms,ready,error}=await myPermissions(db);
 return <main className="la-page">
  <header className="la-page-head"><div><small>Growth</small><h1>Exports</h1><p>Download customer, application, investment, payment, referral and reward records as Excel, CSV or a printable PDF. Choose the columns and filters first. Every export is logged with who ran it and what it contained.</p></div></header>
  <ExportDesk ready={ready} error={error} can={{run:perms.has('exports.run'),sensitive:perms.has('exports.sensitive')}}/>
 </main>;
}
