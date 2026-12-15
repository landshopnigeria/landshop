'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import SiteIcon,{IconChip,type SiteIconName} from './SiteIcon';
import SocialLinks from './SocialLinks';

type Entry={title:string,href:string,icon:SiteIconName,description:string};
type Group={label:string,eyebrow:string,description:string,items:Entry[]};
const groups:Group[]=[
 {label:'Products',eyebrow:'LANDSHOP PRODUCTS',description:'Three pathways to property ownership, investment and home financing.',items:[
  {title:'Develop',href:'/develop',icon:'building',description:'Buy land or homes outright or in instalments'},
  {title:'Incubate',href:'/incubate',icon:'chart',description:'Property-linked investment'},
  {title:'Grow',href:'/grow',icon:'key',description:'Beta Mortgage and Mortgage Xtra home financing'}]},
 {label:'Projects',eyebrow:'LANDSHOP PROJECTS',description:'Explore our current projects.',items:[
  {title:'Famous Gardens',href:'/projects/famous-gardens',icon:'home',description:'Homes in Iberekodo, Ibeju-Lekki'}]}
];
const portal='https://portal.landshopnigeria.com';
const groupsByLabel=Object.fromEntries(groups.map(group=>[group.label,group]));
export default function SiteHeader(){
 const pathname=usePathname()||'/';
 const [menuOpen,setMenuOpen]=useState(false);
 const [expanded,setExpanded]=useState<string|null>(null);
 const [closingGroup,setClosingGroup]=useState<string|null>(null);
 const [navVisible,setNavVisible]=useState(true);
 const navVisibleRef=useRef(true);
 const [focused,setFocused]=useState<string|null>(null);
 const frame=useRef<HTMLDivElement>(null);
 const activeGroup=(expanded||closingGroup)?groupsByLabel[expanded||closingGroup||'']:null;
 const selected=activeGroup?.items.find(i=>i.title===focused)||activeGroup?.items[0];
 useEffect(()=>{setMenuOpen(false);setExpanded(null);setClosingGroup(null);setFocused(null)},[pathname]);
 useEffect(()=>{
  // The slim top strip remains in place. The main glass navigation slides
  // out on scroll down and reappears on scroll up, on desktop and mobile.
  // Accumulating small movements avoids jitter from touchpad/mobile scroll.
  let previous=Math.max(0,window.scrollY);
  let movement=0;
  let frameId=0;
  const publishVisible=(visible:boolean)=>{
   // Avoid redundant React updates on every scroll frame. The header
   // appearance and its approved reveal/hide thresholds stay unchanged.
   if(navVisibleRef.current===visible)return;
   navVisibleRef.current=visible;
   setNavVisible(visible);
  };
  const read=()=>{
   frameId=0;
   const y=Math.max(0,window.scrollY);
   const delta=y-previous;
   previous=y;
   if(y<15||menuOpen||expanded){movement=0;publishVisible(true);return}
   if(Math.abs(delta)<1)return;
   // A deliberate upward scroll immediately triggers the existing
   // gentle reveal animation; no layout work is done in the scroll event.
   if(delta< -2){movement=0;publishVisible(true);return}
   if(delta>0){
    if(!navVisibleRef.current)return;
    movement=Math.max(0,Math.min(90,movement+delta));
    if(y>105&&movement>19){publishVisible(false);movement=0}
   }
  };
  const onScroll=()=>{if(!frameId)frameId=window.requestAnimationFrame(read)};
  window.addEventListener('scroll',onScroll,{passive:true});
  return()=>{window.removeEventListener('scroll',onScroll);if(frameId)window.cancelAnimationFrame(frameId)};
 },[menuOpen,expanded]);
 useEffect(()=>{
  if(expanded){setClosingGroup(expanded);return;}
  if(!closingGroup)return;
  const timer=window.setTimeout(()=>setClosingGroup(null),340);
  return()=>window.clearTimeout(timer);
 },[expanded,closingGroup]);
 useEffect(()=>{
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){setExpanded(null);setMenuOpen(false)}};
  const onPointer=(event:PointerEvent)=>{if(frame.current&&!frame.current.contains(event.target as Node)){setExpanded(null);setMenuOpen(false)}};
  window.addEventListener('keydown',onKey);
  document.addEventListener('pointerdown',onPointer);
  return()=>{window.removeEventListener('keydown',onKey);document.removeEventListener('pointerdown',onPointer)};
 },[]);
 const toggle=(label:string)=>{setExpanded(previous=>previous===label?null:label);setFocused(null)};
 const openHover=(label:string)=>{if(!menuOpen&&window.matchMedia('(hover: hover) and (pointer: fine)').matches){setExpanded(label);setFocused(null)}};
 const topLinks=[{text:'Account',url:portal,icon:'users' as const},{text:'Realtor Portal',url:portal,icon:'key' as const}];
 return <div className={'ls-site-chrome '+(pathname==='/'?'ls31-over-hero':'ls31-standard-page')+' '+(navVisible||menuOpen||expanded?'ls31-nav-visible':'ls31-nav-hidden')+(menuOpen?' ls-mobile-menu-open':'')} ref={frame}>
  <div className="ls-utility-bar"><div className="ls-utility-inner">
   <SocialLinks/>
   <form role="search" action="/search" method="get" className="ls-global-search">
    <SiteIcon name="search" size={19}/><input name="q" type="search" placeholder="Search properties, products, guides…" maxLength={90} aria-label="Search Landshop"/><button type="submit" aria-label="Submit search"><SiteIcon name="arrow" size={18.5}/></button>
   </form>
   <div className="ls-utility-links">{topLinks.map(x=><a href={x.url} key={x.text}><SiteIcon name={x.icon} size={19}/>{x.text}</a>)}</div>
  </div></div>
  <div className="ls-glass-wrap" onMouseLeave={()=>{if(!menuOpen)setExpanded(null)}} onBlurCapture={event=>{if(!menuOpen&&!event.currentTarget.contains(event.relatedTarget as Node|null))setExpanded(null)}}><header className="ls-glass-header">
   <Link href="/" className="ls-brand" aria-label="Landshop homepage">
    <img src="/media/logo-transparent.png" alt="Landshop" width={150} height={63} decoding="async" fetchPriority="high"/>
   </Link>
   <nav className={'ls-primary-nav '+(menuOpen?'ls-nav-mobile-open':'')} aria-label="Site navigation">
    <Link className={'ls-header-link '+(pathname==='/'?'ls-nav-active':'')} href="/" onClick={()=>setMenuOpen(false)}><span>Home</span></Link>
    {groups.map(group=><div className={'ls-header-group '+(expanded===group.label?'ls-group-open':'')} key={group.label} onMouseEnter={()=>openHover(group.label)}>
     <button type="button" className={'ls-header-link ls-nav-toggle '+(group.items.some(item=>pathname===item.href)?'ls-nav-active':'')} onClick={()=>toggle(group.label)} onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();setExpanded(group.label);window.requestAnimationFrame(()=>document.querySelector<HTMLAnchorElement>(menuOpen?'.ls-mobile-subnav a':'#ls-site-mega .ls-mega-list a')?.focus())}}} aria-haspopup="true" aria-expanded={expanded===group.label} aria-controls="ls-site-mega">
      <span>{group.label}</span><SiteIcon name="chevron" size={18.5}/>
     </button>
     {menuOpen&&expanded===group.label&&<div className="ls-mobile-subnav">{group.items.map(item=><Link key={item.title} href={item.href}><IconChip name={item.icon}/><span>{item.title}</span><SiteIcon name="arrow" size={18.5}/></Link>)}</div>}
    </div>)}
    <Link href="/about" className={'ls-header-link '+(pathname==='/about'?'ls-nav-active':'')} onClick={()=>setMenuOpen(false)}>Company</Link>
    <Link href="/services" className={'ls-header-link '+(pathname.startsWith('/services')?'ls-nav-active':'')} onClick={()=>setMenuOpen(false)}>Services</Link>
    <Link href="/contact" className={'ls-header-link '+(pathname==='/contact'?'ls-nav-active':'')} onClick={()=>setMenuOpen(false)}>Contact Us</Link>
    <div className="ls-mobile-bottom"><a href={portal}><SiteIcon name="users" size={23}/>Customer / Realtor Account</a><a href="/contact"><SiteIcon name="help" size={23}/>Support</a></div>
   </nav>
   <div className="ls-header-actions"><a className="ls-start" href={portal}><span>Get Started</span><SiteIcon name="external" size={17}/></a>
    <button className="ls-menu-button" type="button" aria-expanded={menuOpen} aria-label={menuOpen?'Close navigation':'Open navigation'} onClick={()=>{setMenuOpen(x=>!x);setExpanded(null)}}>
     <span className={'ls30-hamburger '+(menuOpen?'ls30-hamburger-open':'')} aria-hidden="true"><i/><i/><i/></span>
    </button>
   </div>
  </header>
  {activeGroup&&!menuOpen&&<section className={'ls-mega '+(expanded?'ls30-mega-opening':'ls30-mega-folding')+(activeGroup.label==='Services'?' ls30-services-menu':'')} id="ls-site-mega" inert={!expanded} aria-label={activeGroup.label+' menu'}>
   <div className="ls-mega-top"><span>{activeGroup.eyebrow}</span><button type="button" onClick={()=>setExpanded(null)} aria-label="Close menu"><SiteIcon name="close" size={19}/></button></div>
   <div className="ls-mega-layout"><div className="ls-mega-list">{activeGroup.items.map(item=><Link key={item.href} className={selected?.href===item.href?'ls-selected':''} href={item.href} onMouseEnter={()=>setFocused(item.title)} onFocus={()=>setFocused(item.title)}><SiteIcon name={item.icon} size={19}/><span>{item.title}</span><SiteIcon name="arrow" size={18.5}/></Link>)}</div>
    <div className="ls-mega-detail"><span className="ls-mega-eyebrow">{activeGroup.label.toUpperCase()} / EXPLORE</span><h2>{selected?.title}</h2><p>{selected?.description}</p><Link className="ls-mega-featured" href={selected?.href||'/applications'}>Explore this page<SiteIcon name="arrow" size={18.5}/></Link></div>
   </div>

  </section>}
  </div>
 </div>;
}
