import {requireLandshopStaff} from '../../../lib/admin-access';
import {MANAGEMENT} from '../platform/format';
import {myPermissions} from '../platform/permissions';
import Unavailable from '../platform/Unavailable';
import RewardDesk from './RewardDesk';
import '../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Referral rewards | Landshop admin'};
export default async function Page(){
 const {db}=await requireLandshopStaff(MANAGEMENT);
 const [rules,events,{perms}]=await Promise.all([
  db.from('referral_reward_rules').select('id,name,trigger_event,level,amount_kobo,percent,active,approved_at,created_at').order('trigger_event').order('level'),
  db.from('referral_reward_events').select('id,user_id,amount_kobo,status,direction,description,created_at,approved_at,subject_ref,decision_note,rule_id').eq('direction','credit').order('created_at',{ascending:false}).limit(300),
  myPermissions(db)
 ]);
 const ids=[...new Set((events.data||[]).map(e=>e.user_id))];
 const people=ids.length?await db.from('profiles').select('id,full_name').in('id',ids):{data:[]};
 const names=Object.fromEntries((people.data||[]).map(p=>[p.id,p.full_name||'Customer']));
 return <main className="la-page">
  <header className="la-page-head"><div><small>Growth</small><h1>Referral rewards</h1><p>Rewards are created only by active rules that an authorised manager switched on, and every reward waits for approval before it can be paid. No rule is active until Landshop sets the amounts.</p></div></header>
  {rules.error?<Unavailable what="Referral rewards" error={rules.error.message}/>:
   <RewardDesk rules={rules.data||[]} events={(events.data||[]).map(e=>({...e,name:names[e.user_id]||'Customer'}))} canManage={perms.has('rewards.manage')}/>}
 </main>;
}
