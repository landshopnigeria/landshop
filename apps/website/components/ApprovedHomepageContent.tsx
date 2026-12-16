'use client';
import Link from 'next/link';
import {useState,type ReactNode} from 'react';
import ApprovedArrow from './ApprovedArrow';
import {useCarouselPlayback} from './useCarouselPlayback';
import {solutionCards,productLogos,promise,partners} from '../lib/social-housing';
import type {FeaturedProperty} from './LandshopHome';

/** Homepage body after the hero, per the owner document (16 Dec 2026):
 * social housing solutions, our promise, partner logos, client testimonials.
 * The global header, hero slider and global footer are rendered elsewhere. */
const reviews=[
 {quote:'Landshop is authentic and experienced. And your customer service is 100%. From social media to follow-up calls. I was just informed by my account officer that my property has appreciated in price. Great.',name:'Emmanuel Sanusi',region:'Ikotun, Lagos'},
 {quote:'I have confidence in Landshop because I’m always contacted while I’m far away. Of course, I will recommend Landshop to friends and family. I am also excited about the value appreciation. That was indeed fast.',name:'Precious Oluwapelumi Adeleye',region:'Maryland, Lagos'},
 {quote:'You guys are any property investor’s top option. You’ve made land purchase very easy and affordable for everyone, including me. Hearing about the growth of my property is awesome, and knowing I can still continue my payment is wonderful.',name:'Ojo Victor Oluwatimilehin',region:'Surulere, Lagos'}
];
export default function ApprovedHomepageContent(_props:{featured:FeaturedProperty[];featuredSlot?:ReactNode}){
 const [reviewIndex,setReviewIndex]=useState(0),[scene,setScene]=useState(0);
 const reviewPlayback=useCarouselPlayback({count:reviews.length,delay:7200,onAdvance:()=>setReviewIndex(v=>(v+1)%reviews.length)});
 const scenePlayback=useCarouselPlayback({count:promise.scenes.length,delay:4200,onAdvance:()=>setScene(v=>(v+1)%promise.scenes.length)});
 return <div className="lsap-home" data-approved-homepage="social-housing-2026-12">
  <section className="lsap-section ls-sh-solutions" id="solutions"><div className="lsap-container">
   <div className="lsap-head"><div><p className="lsap-kicker">SOCIAL HOUSING SOLUTIONS</p><h2>Three ways to own a home, <span>on the income you have today.</span></h2></div></div>
   <div className="ls-sh-solution-grid">{solutionCards.map(card=><Link href={card.href} className="ls-sh-solution" key={card.slug} aria-label={card.name+': '+card.usp}>
    <div className="ls-sh-solution-image"><img src={card.image} alt="" loading="lazy" decoding="async"/></div>
    <div className="ls-sh-solution-body">
     <img className="ls-sh-solution-logo" src={productLogos[card.slug]} alt={card.name} width={520} height={170} loading="lazy" decoding="async"/>
     <h3>{card.usp}</h3><p>{card.line}</p>
     <span className="ls-sh-card-link">{card.button} <ApprovedArrow/></span>
    </div>
   </Link>)}</div>
  </div></section>

  <section className="lsap-promise ls-sh-promise" id="promise"><div className="lsap-container lsap-promise-grid">
   <div><p className="lsap-kicker">OUR PROMISE</p><h2>{promise.headline.replace(' not a luxury.','')} <span>not a luxury.</span></h2><p>{promise.text}</p></div>
   <figure className="ls-sh-story" {...scenePlayback.handlers} aria-label="A home over a lifetime">
    <img src="/owner/2026/estate-residential.webp" alt="Homes in a Nigerian residential estate" loading="lazy" decoding="async"/>
    <figcaption aria-live="polite"><small>{promise.scenes[scene][0]}</small><strong>{promise.scenes[scene][1]}</strong></figcaption>
    <div className="ls-sh-story-dots" aria-hidden="true">{promise.scenes.map((x,i)=><i key={x[0]} className={i===scene?'on':''}/>)}</div>
   </figure>
  </div></section>

  <section className="ls-sh-partners" aria-label="Our partners"><div className="ls-sh-partner-track">
   {[0,1,2,3].map(copy=><div className="ls-sh-partner-set" aria-hidden={copy>0} key={copy}>{partners.slice(0,1).map(name=><span className="ls-sh-partner" key={name+copy}>{name}</span>)}</div>)}
  </div></section>

  <section className="lsap-testimonials" id="stories" {...reviewPlayback.handlers}><div className="lsap-container lsap-story-grid"><div><p className="lsap-kicker">CLIENT TESTIMONIALS</p><h2>Homeowners in <span>their own words.</span></h2><p>Real Landshop clients on owning their land and homes.</p></div><div className="lsap-quote" aria-label="Client testimonials" aria-roledescription="carousel"><span aria-hidden="true">“</span><blockquote>{reviews[reviewIndex].quote}</blockquote><div><div><strong>{reviews[reviewIndex].name.split(' ')[0]}</strong><small>{reviews[reviewIndex].region}</small></div><nav><button type="button" onClick={()=>setReviewIndex(i=>(i+reviews.length-1)%reviews.length)} aria-label="Previous testimonial"><ApprovedArrow direction="left"/></button><span>{reviewIndex+1} / {reviews.length}</span><button type="button" onClick={()=>setReviewIndex(i=>(i+1)%reviews.length)} aria-label="Next testimonial"><ApprovedArrow/></button></nav></div></div></div></section>
 </div>;
}
