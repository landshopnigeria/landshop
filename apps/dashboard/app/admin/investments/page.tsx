import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import Unavailable from '../platform/Unavailable';
import InvestmentDesk from './InvestmentDesk';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Investments | Landshop admin'};
export default async function Page(){
 const {db}=await requireLandshopStaff(MANAGEMENT);
 const [inv,projects,milestones,instal,pays,{perms}]=await Promise.all([
  db.from('investments').select('id,reference,customer_id,application_id,project_id,name,category,start_date,principal_kobo,payment_plan,status,contract_terms,documented_guarantee,created_at').order('created_at',{ascending:false}).limit(500),
  db.from('projects').select('id,slug,name,status,state,location,summary,starts_on,completes_on,is_public').order('name'),
  db.from('project_milestones').select('id,project_id,title,detail,due_on,completed_on,status,sort,is_public').order('sort'),
  db.from('investment_instalments').select('investment_id,amount_kobo,paid_kobo,status,due_date').limit(5000),
  db.from('investment_payments').select('id,investment_id,amount_kobo,paid_at,method,reference,reversed_at,reversal_reason,note').order('paid_at',{ascending:false}).limit(2000),
  myPermissions(db)
 ]);
 if(inv.error)return <main className="la-page"><Unavailable what="Investments" error={inv.error.message}/></main>;
 const ids=[...new Set((inv.data||[]).map(i=>i.customer_id))];
 const people=ids.length?await db.from('profiles').select('id,full_name').in('id',ids):{data:[]};
 const names=Object.fromEntries((people.data||[]).map(p=>[p.id,p.full_name||'Customer']));
 const today=new Date().toISOString().slice(0,10);
 const rows=(inv.data||[]).map(i=>{const ins=(instal.data||[]).filter(x=>x.investment_id===i.id);const ps=(pays.data||[]).filter(p=>p.investment_id===i.id);
  return {...i,customer:names[i.customer_id]||'Customer',paid_kobo:ps.filter(p=>!p.reversed_at).reduce((s,p)=>s+Number(p.amount_kobo),0),
   overdue_kobo:ins.filter(x=>x.due_date<today&&x.status!=='paid'&&x.status!=='waived').reduce((s,x)=>s+Number(x.amount_kobo)-Number(x.paid_kobo),0),payments:ps}});
 return <main className="la-page">
  <header className="la-page-head"><div><small>Investments</small><h1>Investments and projects</h1><p>Record a customer’s investment once their application is approved, keep the payment schedule current and publish project milestones they can follow. Payments are never deleted; a mistake is corrected with a recorded reversal.</p></div></header>
  <InvestmentDesk rows={rows} projects={projects.data||[]} milestones={milestones.data||[]} can={{manage:perms.has('investments.manage'),pay:perms.has('payments.record')}}/>
 </main>;
}
