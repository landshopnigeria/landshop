// Automation Centre: one place to run Landshop's customer journeys across email,
// WhatsApp and SMS. Data comes only from stored records; nothing here is invented.
// Messages are never sent from the browser: staff actions call database functions,
// and the server-side worker sends through the providers.
import Link from '../../../components/IntentLink';
import {requireLandshopStaff} from '../../../lib/admin-access';
import AdminIcon,{type AdminIconName} from '../AdminIcon';
import nextDynamic from 'next/dynamic';
import Overview from './Overview';
// Each tab's code loads only when that tab is opened, so the page stays light.
const loading=()=><div className="ac-card" aria-busy="true"><p style={{margin:0,color:'#5a7367'}}>Loading…</p></div>;
const WorkflowBuilder=nextDynamic(()=>import('./WorkflowBuilder'),{loading});
const TemplateLibrary=nextDynamic(()=>import('./TemplateLibrary'),{loading});
const Campaigns=nextDynamic(()=>import('./Campaigns'),{loading});
const Inbox=nextDynamic(()=>import('./Inbox'),{loading});
const Logs=nextDynamic(()=>import('./Logs'),{loading});
const Analytics=nextDynamic(()=>import('./Analytics'),{loading});
const Settings=nextDynamic(()=>import('./Settings'),{loading});
import './automation-centre.css';
export const dynamic='force-dynamic';
export const metadata={title:'Automation Centre | Landshop admin'};

const TABS:[string,string,AdminIconName][]=[
 ['overview','Overview','grid'],['workflows','Workflows','flow'],['templates','Templates','message'],['campaigns','Campaigns','send'],['inbox','Inbox','inbox'],
 ['logs','Execution logs','list'],['analytics','Analytics','chart'],['settings','Settings','settings']
];
const MANAGEMENT=['owner','ceo','founder','admin','technology_officer','technology_consultant'];

// A missing table or function means the database update has not been applied yet.
function notApplied(e:any){return Boolean(e)&&(/42P01|42883|PGRST20[02]|PGRST116/.test(String(e.code||''))||/does not exist|Could not find/i.test(String(e.message||'')))}

export default async function AutomationCentre({searchParams}:{searchParams:Promise<{tab?:string;id?:string}>}){
 const {db,user}=await requireLandshopStaff(MANAGEMENT);
 const {tab:raw='overview',id}=await searchParams;
 const tab=TABS.some(t=>t[0]===raw)?raw:'overview';
 const probe=await db.from('landshop_comm_settings').select('key,value');
 const pending=notApplied(probe.error);
 const settings=Object.fromEntries((probe.data||[]).map((s:any)=>[s.key,s.value]));
 const channels=await db.from('landshop_comm_channels').select('*').order('channel');

 let body:React.ReactNode=null;
 if(tab==='overview'){
  const now=new Date(),from=new Date(now.getTime()-30*86400e3);
  const [analytics,workflows,runs,failures]=await Promise.all([
   pending?Promise.resolve({data:null,error:null}):db.rpc('landshop_comm_analytics',{p_from:from.toISOString(),p_to:now.toISOString()}),
   db.from('automation_workflows').select('id,name,state,product,category,settings,updated_at').order('updated_at',{ascending:false}),
   pending?Promise.resolve({data:[],error:null}):db.from('automation_runs').select('status,mode').neq('mode','rehearsal').limit(5000),
   db.from('landshop_comm_outbox').select('id,channel,template_id,status,last_error,created_at').in('status',['failed','uncertain']).order('created_at',{ascending:false}).limit(8)
  ]);
  body=<Overview analytics={analytics.data as any} workflows={(workflows.data||[]) as any[]} runs={(runs.data||[]) as any[]}
   failures={(failures.data||[]) as any[]} channels={(channels.data||[]) as any[]} live={(workflows.data||[]).some((w:any)=>w.state==='active'&&w.settings?.live===true)}/>;
 }else if(tab==='workflows'){
  const [workflows,templates]=await Promise.all([
   db.from('automation_workflows').select('*').order('updated_at',{ascending:false}),
   db.from('landshop_comm_templates').select('id,subject,state,channels,category').order('id')
  ]);
  body=<WorkflowBuilder workflows={(workflows.data||[]) as any[]} templates={(templates.data||[]) as any[]} selected={id||null} pending={pending}/>;
 }else if(tab==='templates'){
  const templates=await db.from('landshop_comm_templates').select('*').order('id');
  body=<TemplateLibrary templates={(templates.data||[]) as any[]} selected={id||null} pending={pending}
   testRecipients={settings.test_recipients||{email:[],phone:[]}}/>;
 }else if(tab==='campaigns'){
  const [campaigns,templates]=await Promise.all([
   pending?Promise.resolve({data:[],error:null}):db.from('landshop_comm_campaigns').select('*').order('created_at',{ascending:false}).limit(100),
   db.from('landshop_comm_templates').select('id,subject,state,channels,category').order('id')
  ]);
  body=<Campaigns campaigns={(campaigns.data||[]) as any[]} templates={(templates.data||[]) as any[]} pending={pending||notApplied((campaigns as any).error)}/>;
 }else if(tab==='inbox'){
  body=<Inbox pending={pending} me={user.id}/>;
 }else if(tab==='logs'){
  const [outbox,runs,events]=await Promise.all([
   db.from('landshop_comm_outbox').select('*').order('created_at',{ascending:false}).limit(200),
   pending?Promise.resolve({data:[],error:null}):db.from('automation_runs').select('*').neq('mode','rehearsal').order('started_at',{ascending:false}).limit(100),
   pending?Promise.resolve({data:[],error:null}):db.from('automation_run_events').select('*').order('created_at',{ascending:false}).limit(200)
  ]);
  body=<Logs outbox={(outbox.data||[]) as any[]} runs={(runs.data||[]) as any[]} events={(events.data||[]) as any[]}/>;
 }else if(tab==='analytics'){
  body=<Analytics pending={pending}/>;
 }else{
  const [suppressions,aliases,products]=await Promise.all([
   pending?Promise.resolve({data:[],error:null}):db.from('landshop_comm_suppressions').select('*').is('lifted_at',null).order('created_at',{ascending:false}).limit(200),
   pending?Promise.resolve({data:[],error:null}):db.from('landshop_comm_product_aliases').select('*').order('product'),
   pending?Promise.resolve({data:[],error:null}):db.from('landshop_comm_products').select('*').order('sort_order')
  ]);
  body=<Settings settings={settings} channels={(channels.data||[]) as any[]} suppressions={(suppressions.data||[]) as any[]}
   aliases={(aliases.data||[]) as any[]} products={(products.data||[]) as any[]} pending={pending}/>;
 }

 return <main className="la-page">
  <header className="la-page-head"><div><small>Messages</small><h1>Automation Centre</h1>
   <p>Customer journeys across email, WhatsApp and SMS. Build workflows, edit templates, answer replies and see what each message achieved.</p></div></header>
  <div className="ac">
   <nav className="ac-tabs" aria-label="Automation Centre sections">
    {TABS.map(([k,label,icon])=><Link key={k} href={`/admin/automation-centre?tab=${k}`} aria-current={tab===k?'page':undefined}><AdminIcon name={icon} size={17}/>{label}</Link>)}
   </nav>
   {pending&&<div className="ac-banner" role="status"><AdminIcon name="shield" size={20}/><div><strong>The database update for the Automation Centre is not applied yet.</strong> You can look around, but saving, test sends and analytics start working once the owner approves the update. No messages are sent until each channel is switched on.</div></div>}
   {!pending&&<div className="ac-banner ok" role="status"><AdminIcon name="check" size={20}/><div><strong>Safe by default.</strong> Active workflows run in test mode: they follow real events but send only to the test recipient list. A workflow reaches customers only when it is set live, every business rule in it is confirmed, its channel is switched on and the owner has turned on live sending on the server.</div></div>}
   {body}
  </div>
 </main>;
}
