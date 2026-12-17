'use client';
import ApprovedArrow from './ApprovedArrow';

import {useEffect,useState,useRef,type ReactNode,type CSSProperties} from 'react';
import {preload} from 'react-dom';
import Link from 'next/link';
import ApprovedHomepageContent from './ApprovedHomepageContent';
import {useCarouselPlayback} from './useCarouselPlayback';
import HeroTypingTitle from './HeroTypingTitle';
import {heroSlides} from '../lib/social-housing';
export type FeaturedProperty={id:string,href:string,title:string,location:string,propertyType:string,price:string,collection?:'Prime'|'Luxury',image?:string};
// Owner document (16 Dec 2026): one slide each for Develop, Incubate and Grow.
const slides=heroSlides.map(x=>({...x,name:x.slug.toUpperCase(),title:x.first+' '+x.second}));

export default function Homepage({featured,featuredSlot}:{featured:FeaturedProperty[];featuredSlot?:ReactNode}){
 const [slide,setSlide]=useState(0);
 // The first hero photo is the Largest Contentful Paint: ask for it early, at high priority, per screen size.
 preload(slides[0].mobileImage,{as:'image',fetchPriority:'high',media:'(max-width: 700px)'});
 preload(slides[0].image,{as:'image',fetchPriority:'high',media:'(min-width: 701px)'});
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
   aria-roledescription="carousel" aria-label="Landshop social housing solutions"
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
     <HeroTypingTitle key={current.name} title={current.title} first={current.first} second={current.second} paused={playback.paused}/>
     <p className="hero-v16-copy ls-v23-hero-description">{current.line}</p>
     <div className="hero-v16-actions ls-v23-hero-actions">
      <Link className="primary" href={current.href}>{current.button} <span aria-hidden="true"><ApprovedArrow /></span></Link>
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
