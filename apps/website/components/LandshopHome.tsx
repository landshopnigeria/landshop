'use client';
import ApprovedArrow from './ApprovedArrow';

import {useEffect,useState,useRef,type ReactNode,type CSSProperties} from 'react';
import Link from 'next/link';
import ApprovedHomepageContent from './ApprovedHomepageContent';
import {editorialImages} from '../lib/editorial-imagery';
import {useCarouselPlayback} from './useCarouselPlayback';
import HeroTypingTitle from './HeroTypingTitle';
export type FeaturedProperty={id:string,href:string,title:string,location:string,propertyType:string,price:string,collection?:'Prime'|'Luxury',image?:string};
const slides:{name:string;subtitle:string;title:string;copy:string;image:string;mobileImage:string;primary:string;href:string;secondary?:string;secondaryHref?:string}[]=[
 {name:'LANDSHOP',subtitle:'LANDSHOP PRODUCTS',title:'Plot Your Way to the Future',copy:'A clearer path to property ownership. Explore property, financing and growth solutions designed to help you take practical steps towards your next chapter.',image:'/estates/green-island/residential-concept.webp',mobileImage:'/estates/green-island/residential-concept.webp',primary:'Explore Our Products',href:'/products'},
 {name:'DEVELOP',subtitle:'PROPERTY DEVELOPMENT',title:'Turn a Property Idea into a Considered Development Plan',copy:'Landshop helps you understand the development journey, assess the information required and identify practical next steps. Start with your opportunity, objectives and available resources.',image:'/owner/2026/famous-gardens-homepage-2026-11-desktop.jpg',mobileImage:'/owner/2026/famous-gardens-homepage-2026-11-mobile.jpg',primary:'Speak With a Consultant',href:'/contact'},
 {name:'GROW',subtitle:'HOME FINANCING',title:'Take Informed Steps Towards Property Ownership',copy:'We help you understand the process, prepare commonly required information and identify relevant institutions or products for further assessment.',image:'/estates/maiyegun-beach-estate/coastal-site.webp',mobileImage:'/estates/maiyegun-beach-estate/coastal-site.webp',primary:'Start Now',href:'https://portal.landshopnigeria.com/applications/beta-mortgage'}
];
const titleParts=[['Plot Your Way','to the Future'],['Turn a Property Idea into','a Considered Development Plan'],['Take Informed Steps','Towards Property Ownership']] as const;
const products=[
 {title:'Develop',sub:'Own your future',description:'Discover land and housing opportunities, Prime and Luxury selections.',img:editorialImages.develop.src,href:'/develop'},
 {title:'Incubate',sub:'Explore property investment',description:'Review available property-led investment opportunities and their verified terms.',img:editorialImages.incubate.src,href:'/incubate'},
 {title:'Grow',sub:'Make home ownership possible',description:'Understand Beta Mortgage and Mortgage Xtra financing pathways.',img:editorialImages.grow.src,href:'/grow'}
];

export default function Homepage({featured,featuredSlot}:{featured:FeaturedProperty[];featuredSlot?:ReactNode}){
 const [slide,setSlide]=useState(0);
 // Only the first visible 630 KB hero photograph is requested during initial HTML parsing.
 // Future slides are warmed after the initial paint and remain cached for smooth fades.
 const [readyBackgrounds,setReadyBackgrounds]=useState<number[]>([0]);
 const touchStartX=useRef<number|null>(null);
 const goToSlide=(next:number)=>{setSlide((next+slides.length)%slides.length);};
 const selectSlideFromControl=(event:React.MouseEvent<HTMLButtonElement>,next:number)=>{
  goToSlide(next);
  // Pointer taps must not leave a carousel control focused and the autoplay permanently paused.
  // Preserve keyboard focus so keyboard visitors can read the slide without auto-advance.
  if(!event.currentTarget.matches(':focus-visible'))event.currentTarget.blur();
 };
 const playback=useCarouselPlayback({
  count:slides.length,delay:6800,onAdvance:()=>setSlide(i=>(i+1)%slides.length)
 });
 const onTouchStart=(event:React.TouchEvent<HTMLElement>)=>{
  touchStartX.current=event.changedTouches[0]?.screenX??null;
  playback.handlers.onTouchStart();
 };
 const onTouchEnd=(event:React.TouchEvent<HTMLElement>)=>{
  const start=touchStartX.current;touchStartX.current=null;
  playback.handlers.onTouchEnd();
  if(start===null)return;
  const change=event.changedTouches[0]?.screenX-start;
  if(Math.abs(change)>55)goToSlide(slide+(change<0?1:-1));
 };
 useEffect(()=>{
  const next=(slide+1)%slides.length;
  if(readyBackgrounds.includes(next))return;
  // Do not prefetch decorative images on connections with data-saving enabled.
  const connection=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
  if(connection?.saveData)return;
  let active=true;
  const timer=window.setTimeout(()=>{
   const image=new window.Image();
   image.decoding='async';
   image.onload=()=>{if(active)setReadyBackgrounds(previous=>previous.includes(next)?previous:[...previous,next])};
   image.src=window.matchMedia('(max-width: 700px)').matches?slides[next].mobileImage:slides[next].image;
  },1700);
  return()=>{active=false;window.clearTimeout(timer)};
 },[slide,readyBackgrounds]);

 const current=slides[slide];
 return <main>

  <section className="hero hero-v16 ls-v23-hero" data-landshop-hero="v16-separated-product-slides"
   data-v23-design="cinematic-property-video-preview" data-active-product={current.name}
   aria-roledescription="carousel" aria-label="Landshop product opportunities"
   onMouseEnter={playback.handlers.onMouseEnter} onMouseLeave={playback.handlers.onMouseLeave}
   onFocusCapture={playback.handlers.onFocusCapture} onBlurCapture={playback.handlers.onBlurCapture}
   onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={playback.handlers.onTouchCancel}
   onKeyDown={event=>{if(event.key==='ArrowLeft'){event.preventDefault();goToSlide(slide-1)}if(event.key==='ArrowRight'){event.preventDefault();goToSlide(slide+1)}}}>
   <div className="hero-v16-media ls-v23-hero-media" aria-hidden="true">{slides.map((item,i)=>
     <div key={item.name} className={'hero-v16-image '+(slide===i?'is-visible':'')}
       style={{
        '--ls-hero-desktop':readyBackgrounds.includes(i)||slide===i?'url("'+item.image+'")':'none',
        '--ls-hero-mobile':readyBackgrounds.includes(i)||slide===i?'url("'+item.mobileImage+'")':'none'
       } as CSSProperties}/>)}</div>
   <div className="hero-v16-wash ls-v23-hero-wash" aria-hidden="true"/>
   <div className="hero-v16-inner ls-v23-hero-inner">
    <div className="hero-v16-content ls-v23-hero-content" key={current.name}>
     <span className="eyebrow hero-v16-eyebrow">{current.subtitle}</span>
     <HeroTypingTitle key={current.name} title={current.title} first={titleParts[slide][0]} second={titleParts[slide][1]} paused={playback.paused}/>
     <p className="hero-v16-copy ls-v23-hero-description">{current.copy}</p>
     <div className="hero-v16-actions ls-v23-hero-actions">
      <Link className="primary" href={current.href}>{current.primary} <span aria-hidden="true"><ApprovedArrow /></span></Link>
      {current.secondary&&current.secondaryHref&&<Link className="hero-v16-secondary" href={current.secondaryHref}>{current.secondary} <span aria-hidden="true"><ApprovedArrow /></span></Link>}
     </div>
    </div>
    <div className="hero-v16-controls ls-v23-hero-controls" aria-label="Choose a Landshop product slide">
     <div className="hero-v16-indicators">{slides.map((item,i)=>
      <button key={item.name} type="button" aria-label={'Show '+item.name+' slide'}
       aria-current={slide===i?'true':undefined} className={slide===i?'selected':''}
       onClick={event=>selectSlideFromControl(event,i)}><span className="ls-v23-control-dot" aria-hidden="true"/></button>)}</div>
     <div className="hero-v16-arrows"><button type="button" aria-label="Previous slide" onClick={event=>selectSlideFromControl(event,slide-1)}><ApprovedArrow direction="left" /></button>
      <button type="button" aria-label="Next slide" onClick={event=>selectSlideFromControl(event,slide+1)}><ApprovedArrow /></button></div>
    </div>
   </div>
  </section>
  <ApprovedHomepageContent featured={featured} featuredSlot={featuredSlot}/>

 </main>;
}
