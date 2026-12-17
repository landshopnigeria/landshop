import {cardImage} from '../lib/responsive-image';
import Link from 'next/link';
import type {ReactNode} from 'react';
import ApprovedArrow from './ApprovedArrow';
import TeamCarousel from './TeamCarousel';
import {careContact,companyLinks,solutionCards} from '../lib/social-housing';

/**
 * Company pages from the owner document (16 Dec 2026): About us, Vision and
 * mission, Our team, Career (round 4 removed Publications and Customer experience).
 * Colour mix from the owner's reference: orange kickers, deep-green titles,
 * mint panels, and full-width green and black sections between white ones.
 */
export function CompanyHero({kicker,title,intro,image,imageAlt,children}:{kicker:string;title:string;intro:string;image?:string;imageAlt?:string;children?:ReactNode}){
 return <section className="r3-co-hero"><div className="r3-wrap r3-co-hero-grid">
  <div><p className="r3-kicker">{kicker}</p><h1>{title}</h1><p className="r3-lead">{intro}</p>{children}</div>
  {image&&<div className="r3-co-photo"><img src={image} alt={imageAlt||''} fetchPriority="high" decoding="async"/></div>}
 </div></section>;
}
export function CompanyLinksBand({current}:{current:string}){
 return <section className="r3-band r3-band-black"><div className="r3-wrap">
  <div className="r3-band-head"><p className="r3-kicker">COMPANY</p><h2>More about Landshop.</h2></div>
  <nav className="r3-co-links" aria-label="Company pages">{companyLinks.filter(l=>l.href!==current).map(l=><Link key={l.href} href={l.href}><span><strong>{l.title}</strong><small>{l.description}</small></span><ApprovedArrow/></Link>)}</nav>
 </div></section>;
}
function Solutions(){
 return <div className="r3-co-solutions">{solutionCards.map(c=><Link key={c.slug} href={c.href}><small>{c.name}</small><strong>{c.usp}</strong><span>{c.line}</span><em>{c.button} <ApprovedArrow/></em></Link>)}</div>;
}

const story:[string,string][]=[
 ['2017','Landshop starts, helping Nigerians buy land in verified estates.'],
 ['Plans that fit pay','Instalment plans of up to 10 years make a plot possible on a monthly income.'],
 ['Shared and financed homes','Incubate slots and Grow mortgages bring home ownership within reach.'],
 ['Today','A social housing company helping working families own a home.']
];
const solutionsList:[string,string][]=[
 ['Small slots','Start with a slot you can afford and grow it over time.'],
 ['Long payment plans','Spread the cost of land or a house over up to 10 years.'],
 ['Mortgages from 20% down','Move in early and pay the rest over up to 30 years.'],
 ['Verified estates','Every plot and home comes with checked title documents.']
];
/** Owner round 4 About page: Who we are, Our story timeline, Vision and mission, Products, Social housing solutions, Our team. */
export function AboutPage(){
 return <main className="r3-page r4-about">
  <section className="r3-co-hero r4-about-hero"><div className="r3-wrap r3-co-hero-grid">
   <div><p className="r3-kicker">WHO WE ARE</p><h1>Landshop is a social housing company.</h1><p className="r3-lead">We believe every hardworking Nigerian should be able to own a home. Small slots, instalment plans of up to 10 years and mortgages from 20% down turn home ownership into a plan you can follow, on the income you have today.</p></div>
   <div className="r3-co-photo r4-pop-photo"><img src="/owner/2026/famous-exterior.webp" alt="Homes at Famous Gardens, a Landshop estate" fetchPriority="high" decoding="async"/></div>
  </div></section>
  <section className="r4-story" id="about-our-story"><div className="r3-wrap"><div className="r4-glass">
   <div className="r3-band-head"><p className="r3-kicker">OUR STORY</p><h2>From one plot to a home of your own.</h2><p>Too many Nigerians work hard, pay rent every year and still wait for a home of their own. We started Landshop to change that, one slot, one instalment and one 20% down payment at a time.</p></div>
   <ol className="r4-timeline">{story.map(([t,x],i)=><li key={t} style={{['--i' as string]:i}}><span className="r4-node" aria-hidden="true"><b>{i+1}</b></span><h3>{t}</h3><p>{x}</p></li>)}</ol>
  </div></div></section>
  <section className="r3-band r3-band-green" id="about-vision-mission"><div className="r3-wrap r3-vm">
   <article><span className="r3-tag">VISION</span><h2>A Nigeria where every working family owns a home.</h2></article>
   <article><span className="r3-tag">MISSION</span><h2>To make home ownership possible on everyday income, through small slots, long payment plans and fair mortgages.</h2></article>
  </div></section>
  <section className="r3-band" id="about-products"><div className="r3-wrap">
   <div className="r3-band-head"><p className="r3-kicker">PRODUCTS</p><h2>Three ways to own a home.</h2></div>
   <div className="r4-products">{solutionCards.map(c=><Link key={c.slug} href={c.href}><span className="r4-product-photo"><img src={c.image} {...cardImage(c.image)} alt="" loading="lazy" decoding="async"/></span><span className="r4-product-text"><small>{c.name}</small><strong>{c.usp}</strong><span>{c.line}</span><em>Explore {c.name} <ApprovedArrow/></em></span></Link>)}</div>
  </div></section>
  <section className="r3-band r3-band-mint" id="about-solutions"><div className="r3-wrap">
   <div className="r3-band-head"><p className="r3-kicker">SOCIAL HOUSING SOLUTIONS</p><h2>A home is a right, not a luxury.</h2><p>Here is how we make home ownership possible on the income you have today.</p></div>
   <div className="r3-grid-4 r4-solutions">{solutionsList.map(([t,x],i)=><article key={t}><b>{i+1}</b><h3>{t}</h3><p>{x}</p></article>)}</div>
  </div></section>
  <TeamCarousel/>
 </main>;
}

export function VisionMissionPage(){
 return <main className="r3-page">
  <CompanyHero kicker="ABOUT US" title="Landshop is a social housing company." intro="We believe every hardworking Nigerian should be able to own a home. Small slots, instalment plans of up to 10 years and mortgages from 20% down turn home ownership into a plan you can follow, on the income you have today." image="/owner/2026/famous-completed-homes.webp" imageAlt="Completed homes at Famous Gardens, a Landshop estate"/>
  <section className="r3-band r3-band-green"><div className="r3-wrap r3-vm">
   <article><span className="r3-tag">VISION</span><h2>A Nigeria where every working family owns a home.</h2></article>
   <article><span className="r3-tag">MISSION</span><h2>To make home ownership possible on everyday income, through small slots, long payment plans and fair mortgages.</h2></article>
  </div></section>
  <section className="r3-band"><div className="r3-wrap">
   <div className="r3-band-head"><p className="r3-kicker">HOW WE DO IT</p><h2>Three ways to own a home.</h2></div>
   <Solutions/>
  </div></section>
  <CompanyLinksBand current="/company/vision-mission"/>
 </main>;
}

const teams=[
 ['Customer experience','Answers your questions, books inspections and follows up on every form you send.'],
 ['Property and development','Runs our estates, site visits and project documents.'],
 ['Legal and documentation','Prepares and checks the title documents for every plot and home.'],
 ['Finance and mortgages','Handles payment plans and works with Living Trust Mortgage Bank on Grow.']
];
export function TeamPage(){
 return <main className="r3-page">
  <CompanyHero kicker="OUR TEAM" title="The people behind Landshop." intro="Leadership first, then the teams you will meet on your way home. Select a photo to read each profile." image="/owner/2026/garden-site-team.webp" imageAlt="The Landshop project team on site"/>
  <TeamCarousel kicker="LEADERSHIP" title="Meet our team."/>
  <section className="r3-band r3-band-green"><div className="r3-wrap">
   <div className="r3-band-head"><p className="r3-kicker">OUR TEAMS</p><h2>Who helps you, step by step.</h2></div>
   <div className="r3-grid-4">{teams.map(([t,x],i)=><article key={t}><b>{i+1}</b><h3>{t}</h3><p>{x}</p></article>)}</div>
  </div></section>
  <CompanyLinksBand current="/company/team"/>
 </main>;
}

export function CareersPage(){
 const apply='mailto:'+careContact.email+'?subject='+encodeURIComponent('Careers at Landshop');
 return <main className="r3-page">
  <CompanyHero kicker="CAREER" title="Work with us." intro="Help more Nigerians own a home. Each open role has an Apply button that opens an email to our team." image="/owner/2026/garden-building-workers.webp" imageAlt="Builders at work on a Landshop estate"/>
  <section className="r3-band r3-band-mint"><div className="r3-wrap">
   <div className="r3-band-head"><p className="r3-kicker">OPEN ROLES</p><h2>No open roles right now.</h2><p>New roles are posted here first. You can still send us your CV and we will keep it on file.</p></div>
   <a className="r3-btn r3-btn-orange" href={apply}>Send my CV <ApprovedArrow/></a>
  </div></section>
  <section className="r3-band r3-band-green"><div className="r3-wrap">
   <div className="r3-band-head"><p className="r3-kicker">WHY LANDSHOP</p><h2>Work that puts families in homes.</h2></div>
   <div className="r3-grid-3">{[['A clear purpose','Every plot sold and every mortgage approved is a family closer to a home.'],['Real projects','Work on estates you can visit, from the first plot to the last key.'],['Room to grow','Learn across sales, property, finance and customer care.']].map(([t,x])=><article key={t}><h3>{t}</h3><p>{x}</p></article>)}</div>
  </div></section>
  <CompanyLinksBand current="/company/careers"/>
 </main>;
}
