import {requireLandshopStaff} from '../../../lib/admin-access';
import MessageControls,{type Journey} from './MessageControls';
export const dynamic='force-dynamic';
export const metadata={title:'Automatic messages | Landshop admin'};
// What each automatic email is for, in plain words, in the order a customer meets them.
const JOURNEYS:Record<string,{title:string;when:string;order:number}>={
 account_created:{title:'Welcome',when:'A customer creates a Landshop account',order:1},
 contact_submitted:{title:'Enquiry received',when:'Someone sends a website form or enquiry',order:2},
 application_received:{title:'Application received',when:'A customer submits a product form',order:3},
 application_in_review:{title:'Application under review',when:'You move an application to review',order:4},
 application_info_needed:{title:'More information needed',when:'You ask the customer for more information',order:5},
 application_approved:{title:'Application approved',when:'You approve an application',order:6},
 application_declined:{title:'Application not approved',when:'You decline an application',order:7},
 inspection_requested:{title:'Inspection request received',when:'Someone books a property inspection',order:8},
 inspection_confirmed:{title:'Inspection confirmed',when:'Staff confirm the inspection date and time',order:9},
 payment_verified:{title:'Payment received',when:'A payment is verified',order:10},
 referral_joined:{title:'Referral joined',when:'Someone signs up with a customer’s referral link',order:11},
 referral_reward_approved:{title:'Referral reward approved',when:'A referral reward is approved',order:12},
 referral_reward_paid:{title:'Referral reward paid',when:'A referral reward is paid out',order:13}
};
const PLAN:Record<string,string>={develop_land:'Develop Land',develop_house:'Develop House',beta_mortgage:'Beta Mortgage',mortgage_xtra:'Mortgage Xtra',inspection:'Inspection form',incubate:'Incubate',thrift:'Thrift'};
export default async function Messages(){
 const {db}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 const [rules,channel,outbox,recent]=await Promise.all([
  db.from('landshop_comm_delivery_rules').select('id,event_type,product,template_id,enabled,delay_seconds').eq('channel','email'),
  db.from('landshop_comm_channels').select('enabled,provider').eq('channel','email').maybeSingle(),
  db.from('landshop_comm_outbox').select('status,template_id').eq('channel','email').limit(10000),
  db.from('landshop_comm_outbox').select('id,status,template_id,created_at,accepted_at,last_error,contact_id').eq('channel','email').order('created_at',{ascending:false}).limit(25)
 ]);
 const templateIds=Array.from(new Set((rules.data||[]).map(r=>r.template_id)));
 const contactIds=Array.from(new Set((recent.data||[]).map(r=>r.contact_id)));
 const [templates,contacts]=await Promise.all([
  templateIds.length?db.from('landshop_comm_templates').select('id,subject,headline,body,state').in('id',templateIds):Promise.resolve({data:[],error:null}),
  contactIds.length?db.from('landshop_comm_contacts').select('id,email,full_name').in('id',contactIds):Promise.resolve({data:[],error:null})
 ]);
 const tpl=new Map((templates.data||[]).map((t:any)=>[t.id,t]));
 const sentBy:Record<string,number>={};for(const o of outbox.data||[])if(['accepted','delivered'].includes(o.status))sentBy[o.template_id]=(sentBy[o.template_id]||0)+1;
 const journeys:Journey[]=(rules.data||[]).filter(r=>JOURNEYS[r.event_type]).map(r=>{const t:any=tpl.get(r.template_id)||{};return {
  id:r.id,event:r.event_type,title:JOURNEYS[r.event_type].title+(r.product?' · '+(PLAN[r.product]||r.product):''),when:JOURNEYS[r.event_type].when,
  order:JOURNEYS[r.event_type].order,enabled:r.enabled,template:r.template_id,subject:t.subject||'',headline:t.headline||'',body:t.body||'',
  approved:t.state==='approved',sent:sentBy[r.template_id]||0}}).sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title));
 const counts:Record<string,number>={};for(const o of outbox.data||[])counts[o.status]=(counts[o.status]||0)+1;
 const people=new Map((contacts.data||[]).map((c:any)=>[c.id,c]));
 const log=(recent.data||[]).map(o=>{const c:any=people.get(o.contact_id);return {id:o.id,status:o.status,template:o.template_id,subject:(tpl.get(o.template_id) as any)?.subject||o.template_id,created_at:o.created_at,to:c?.email||'',name:c?.full_name||'',error:o.last_error||''}});
 return <main className="la-page">
  <header className="la-page-head"><div><small>Messages</small><h1>Automatic messages</h1><p>Emails Landshop sends by itself when something happens to a customer. Each one uses your Landshop email template.</p></div></header>
  <MessageControls emailOn={channel.data?.enabled===true} journeys={journeys} counts={counts} log={log} loadError={Boolean(rules.error||channel.error)}/>
 </main>;
}
