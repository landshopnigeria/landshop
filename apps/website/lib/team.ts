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
