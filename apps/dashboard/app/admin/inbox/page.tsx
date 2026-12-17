import {requireLandshopStaff} from '../../../lib/admin-access';
import IntakeView,{type IntakeRow} from './IntakeView';
export const dynamic='force-dynamic';
export const metadata={title:'Everything received | Landshop admin'};
export default async function Page({searchParams}:{searchParams:Promise<{kind?:string;q?:string}>}){
 const {kind='',q=''}=await searchParams;
 const {db}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 const [{data,error},checks]=await Promise.all([
  db.rpc('landshop_admin_intake',{p_limit:2000}),
  // Owner request 17 Dec 2026: mark entries whose details look fake. Missing table = no badges.
  db.from('landshop_submission_checks').select('source,source_id,verdict,review_decision').neq('verdict','ok').limit(5000)
 ]);
 const suspicious=Object.fromEntries((checks.data||[]).map(c=>[c.source+':'+c.source_id,c.review_decision==='genuine'?'':c.review_decision==='fake'?'fake':c.verdict]).filter(([,v])=>v));
 return <IntakeView suspicious={suspicious} rows={(data||[]) as IntakeRow[]} kind={kind.slice(0,20)} q={q.trim().slice(0,80)} error={error?(/function|schema cache|PGRST202/.test(error.message)?'This list needs its database update, which has not been added yet.':'This list could not be loaded. Your account may need management access.'):undefined}/>;
}
