import type {SocialPlatform} from './social-links';

/**
 * Team members for the About page and the Our team page (owner round 4, 16 Dec 2026).
 * Replace each placeholder with the person's approved name, passport photo (put it in
 * public/owner/team/), bio and profile links. A missing photo shows the branded frame.
 */
export type TeamMember={name:string;role:string;bio:string;photo?:string;socials:{platform:SocialPlatform;url:string|null}[]};
const socials=():TeamMember['socials']=>[
 {platform:'linkedin',url:null},{platform:'x',url:null},{platform:'instagram',url:null}
];
export const teamMembers:TeamMember[]=[
 {name:'Name to confirm',role:'Managing Director',bio:'Leads Landshop and its social housing plan, so more working families can own a home on the income they have today.',socials:socials()},
 {name:'Name to confirm',role:'Executive Director',bio:'Oversees our estates, partners and the plans that make each home affordable from the first instalment.',socials:socials()},
 {name:'Name to confirm',role:'Head of Operations',bio:'Runs site visits, project delivery and the documents for every plot and home we sell.',socials:socials()},
 {name:'Name to confirm',role:'Head of Finance and Mortgages',bio:'Manages payment plans and works with our partner bank on Grow mortgages from 20% down.',socials:socials()},
 {name:'Name to confirm',role:'Head of Customer Experience',bio:'Makes sure every question is answered and every application is followed up, step by step.',socials:socials()},
 {name:'Name to confirm',role:'Head of Legal and Documentation',bio:'Prepares and checks the title documents for every plot and home, so what you buy is verified.',socials:socials()}
];

/** Rows from the CMS table landshop_site_team_members, checked again before they reach the page. */
export type TeamRow={name:string;role:string;bio:string|null;photo_url:string|null;linkedin_url:string|null;x_url:string|null;instagram_url:string|null};
const safePhoto=(u:string|null)=>u&&(/^\/[A-Za-z0-9._/-]+$/.test(u)||/^https:\/\/iwkfagzkogzidrbbezds\.supabase\.co\/storage\/v1\/object\/public\/landshop-website-public\/[A-Za-z0-9._/-]+$/.test(u))?u:undefined;
const safeLink=(u:string|null,host:RegExp)=>u&&host.test(u)?u:null;
export function teamFromRows(rows:TeamRow[]):TeamMember[]{
 return rows.filter(r=>r&&typeof r.name==='string'&&typeof r.role==='string').map(r=>({
  name:r.name.slice(0,120),role:r.role.slice(0,120),bio:(r.bio||'').slice(0,1200),photo:safePhoto(r.photo_url),
  socials:[
   {platform:'linkedin',url:safeLink(r.linkedin_url,/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//)},
   {platform:'x',url:safeLink(r.x_url,/^https:\/\/(www\.)?(x|twitter)\.com\//)},
   {platform:'instagram',url:safeLink(r.instagram_url,/^https:\/\/(www\.)?instagram\.com\//)}
  ]
 }));
}
