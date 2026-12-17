import {requireLandshopStaff} from '../../../lib/admin-access';
import type {IntakeRow} from '../inbox/IntakeView';
import ChecksView,{type Check} from './ChecksView';
export const dynamic='force-dynamic';
export const metadata={title:'Suspicious entries | Landshop admin'};

/** Owner request 17 Dec 2026: show staff every form entry whose name, email, phone or message looks fake. */
export default async function Page({searchParams}:{searchParams:Promise<{show?:string}>}){
 const {show='open'}=await searchParams;
 const {db}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 const [checks,intake]=await Promise.all([
  db.from('landshop_submission_checks').select('id,source,source_id,verdict,flags,server_summary,review_decision,created_at').neq('verdict','ok').order('created_at',{ascending:false}).limit(500),
  db.rpc('landshop_admin_intake',{p_limit:2000})
 ]);
 const rows=(checks.data||[]) as Check[];
 const byKey=new Map(((intake.data||[]) as IntakeRow[]).map(r=>[r.kind+':'+r.item_id,r]));
 const missing=checks.error&&/relation|schema cache|PGRST20/.test(checks.error.message);
 return <ChecksView rows={rows} byKey={Object.fromEntries(byKey)} show={show} error={missing?'missing':checks.error?'failed':undefined}/>;
}
