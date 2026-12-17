// Owner request (16 Dec 2026, later the same day): the full admin dashboard is back,
// rebuilt and regrouped so customer data, applications and automatic messages sit
// first. Every earlier Command Center page stays reachable. WorkDeck stays hidden.
import type {AdminIconName} from './AdminIcon';
export const commandNavigation:{group:string,items:[string,string,AdminIconName][]}[]=[
 {group:'Overview',items:[['Dashboard','/admin','grid']]},
 {group:'Customers',items:[['Everything received','/admin/inbox','inbox'],['Customers','/admin/customers','users'],['Suspicious entries','/admin/checks','shield'],['Applications','/admin/applications','document'],['Enquiries','/admin/enquiries','mail'],['Contact queue','/admin/contact','phone'],['Customer activity','/admin/customer-activity','clock'],['KYC & compliance','/admin/kyc','shield'],['Support inbox','/admin/support','help'],['Client surveys','/admin/surveys','survey']]},
 {group:'Messages',items:[['Automation Centre','/admin/automation-centre','flow'],['Automatic messages','/admin/messages','refresh'],['Email templates','/admin/communications','message'],['Outbound delivery','/admin/communications/delivery','send'],['Newsletter','/admin/newsletter','mail']]},
 {group:'Growth',items:[['Referrals','/admin/reports/referrals','share'],['Reports & exports','/admin/reports','chart']]},
 {group:'Website',items:[['Visual Studio','/admin/studio','studio'],['Website editor','/admin/content','settings'],['Archive & partner logos','/admin/content/collections','image'],['Article comments','/admin/comments','message']]},
 {group:'Operations',items:[['Properties','/admin/properties','home'],['Inspections','/admin/properties/inspections','calendar'],['Land allocation','/admin/seven-cities','land'],['Import center','/admin/properties/import/advanced','upload'],['Operational readiness','/admin/operations/readiness','check'],['Workflow studio','/admin/automation','flow']]},
 {group:'Team',items:[['Staff & roles','/admin/staff','briefcase'],['All accounts','/admin/users','user'],['Workforce','/admin/workforce','users'],['Staff reports','/admin/reports/staff','chart'],['Audit trail','/admin/audit','list']]}
];
