'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useState} from 'react';

/**
 * Landshop global breadcrumb (owner-approved "third design", 16 Dec 2026):
 * mint first segment with an orange outline home icon, white angled chevron,
 * deep-green current-page segment. One component for every internal page.
 *
 * Labels come from the route: a label for each known route segment, and for
 * dynamic routes (articles, projects, properties) the page's own metadata
 * title, read from the document once the page has loaded.
 */
const LABELS:Record<string,string>={
 about:'About Us',company:'Company','vision-mission':'Vision and Mission',team:'Our Team',careers:'Careers',
 publications:'Publications','customer-experience':'Customer Experience',insights:'Insights',contact:'Contact Us',
 partnerships:'Partnerships',partners:'Partners',develop:'Develop',incubate:'Incubate',grow:'Grow',
 'loan-calculator':'Loan Calculator','mortgage-calculator':'Mortgage Calculator','investment-calculator':'Investment Calculator',
 projects:'Projects',properties:'Properties',estates:'Estates',locations:'Locations',products:'Products',plans:'Plans',
 services:'Services',privacy:'Privacy Policy',terms:'Terms and Conditions',testimonials:'Testimonials',thrift:'Thrift',
 visit:'Book an Inspection',search:'Search',applications:'Applications',offers:'Offers','offer-terms':'Offer Terms',
 'mortgage-review':'Mortgage Review',collections:'Collections',homes:'Homes','famous-gardens':'Famous Gardens',
 newsletter:'Newsletter',unsubscribe:'Unsubscribe','coming-soon':'Coming Soon'
};
/** Parent segments that have no page of their own link to the nearest real page. */
const PARENT_HREF:Record<string,string>={'/company':'/about','/plans':'/products','/homes':'/projects','/homes/famous-gardens':'/projects/famous-gardens','/collections':'/properties','/offers':'/offer-terms','/newsletter':'/'};
const humanize=(segment:string)=>decodeURIComponent(segment).replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const titleFromDocument=()=>{
 const raw=(typeof document!=='undefined'?document.title:'')||'';
 const first=raw.split(' | ')[0].trim();
 return first&&!/^Landshop Nigeria$/i.test(first)?first:'';
};

export type Crumb={label:string;href?:string};
export function crumbsFor(pathname:string):Crumb[]{
 const parts=pathname.split('?')[0].split('/').filter(Boolean);
 return parts.map((part,i)=>{
  const path='/'+parts.slice(0,i+1).join('/');
  return {label:LABELS[part]||humanize(part),href:i===parts.length-1?undefined:(PARENT_HREF[path]||path)};
 });
}

function HomeIcon(){
 return <svg className="ls-crumb-home-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
  <path d="M3.5 11.2 12 4l8.5 7.2" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M5.8 9.6V19a1 1 0 0 0 1 1h3.4v-5.2h3.6V20h3.4a1 1 0 0 0 1-1V9.6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/>
 </svg>;
}

export default function Breadcrumb(){
 const pathname=usePathname()||'/';
 const [metaTitle,setMetaTitle]=useState('');
 const known=pathname.split('/').filter(Boolean).pop()||'';
 const needsMeta=!LABELS[known];
 useEffect(()=>{
  setMetaTitle('');
  if(!needsMeta)return;
  // Dynamic pages: use the page's own metadata title once it is in the document.
  const read=()=>setMetaTitle(titleFromDocument());
  read();
  const timer=window.setTimeout(read,250);
  return()=>window.clearTimeout(timer);
 },[pathname,needsMeta]);
 if(pathname==='/'||pathname.startsWith('/newsletter/unsubscribe'))return null;
 const items=crumbsFor(pathname);
 if(!items.length)return null;
 if(needsMeta&&metaTitle)items[items.length-1]={label:metaTitle};
 const current=items[items.length-1];
 const middle=items.slice(0,-1);
 return <div className="ls-crumb-band">
  <nav className="ls-crumb" aria-label="Breadcrumb">
   <ol>
    <li className="ls-crumb-seg ls-crumb-first"><Link href="/"><HomeIcon/><span className="ls-crumb-divider" aria-hidden="true"/><span>Home</span></Link></li>
    {middle.map(item=><li className="ls-crumb-seg ls-crumb-mid" key={item.label}>{item.href?<Link href={item.href}>{item.label}</Link>:<span>{item.label}</span>}</li>)}
    <li className="ls-crumb-seg ls-crumb-current" aria-current="page"><span title={current.label}>{current.label}</span></li>
   </ol>
  </nav>
 </div>;
}
