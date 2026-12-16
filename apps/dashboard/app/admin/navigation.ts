// Owner request (16 Dec 2026, later the same day): the full admin dashboard is back,
// rebuilt and regrouped so customer data, applications and automatic messages sit
// first. Every earlier Command Center page stays reachable. WorkDeck stays hidden.
export const commandNavigation=[
 {group:'Overview',items:[['Dashboard','/admin','◧']]},
 {group:'Customers',items:[['Customers','/admin/customers','◉'],['Applications','/admin/applications','▤'],['Enquiries','/admin/enquiries','✉'],['Contact queue','/admin/contact','☏'],['Customer activity','/admin/customer-activity','◷'],['KYC & compliance','/admin/kyc','◇'],['Support inbox','/admin/support','✦'],['Client surveys','/admin/surveys','☰']]},
 {group:'Messages',items:[['Automatic messages','/admin/messages','⟳'],['Email templates','/admin/communications','✎'],['Outbound delivery','/admin/communications/delivery','↗'],['Newsletter','/admin/newsletter','✉']]},
 {group:'Growth',items:[['Referrals','/admin/reports/referrals','⇄'],['Reports & exports','/admin/reports','▥']]},
 {group:'Website',items:[['Website editor','/admin/content','✎'],['Archive & partner logos','/admin/content/collections','▣'],['Article comments','/admin/comments','☷']]},
 {group:'Operations',items:[['Properties','/admin/properties','⌂'],['Inspections','/admin/properties/inspections','▦'],['Land allocation','/admin/seven-cities','⌖'],['Import center','/admin/properties/import/advanced','⇧'],['Operational readiness','/admin/operations/readiness','✓'],['Workflow studio','/admin/automation','⌘']]},
 {group:'Team',items:[['Staff & roles','/admin/staff','♙'],['All accounts','/admin/users','♧'],['Workforce','/admin/workforce','◔'],['Staff reports','/admin/reports/staff','▤'],['Audit trail','/admin/audit','◷']]}
];
