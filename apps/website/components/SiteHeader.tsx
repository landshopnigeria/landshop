'use client';
import {useEffect,useRef,useState} from 'react';
import Link,{useSiteOrigin} from './SiteLink';
import {usePathname} from 'next/navigation';
import SiteIcon,{type SiteIconName} from './SiteIcon';
import SocialLinks from './SocialLinks';
import {companyLinks} from '../lib/social-housing';
import SiteSearch from './SiteSearch';

type Entry={title:string,href:string,icon:SiteIconName,description:string};
type Group={label:string,eyebrow:string,description:string,items:Entry[]};
// Owner (16 Dec 2026, round 4): Home, Company (About, Vision and mission, Our team, Careers), Insights, Contact Us.
// The orange button is Partner with us and opens the Contact Us page.
const groups:Group[]=[
 {label:'Company',eyebrow:'LANDSHOP COMPANY',description:'Landshop is a social housing company.',items:companyLinks.map((item,i)=>({
  title:item.title,href:item.href,description:item.description,
  icon:(['home','compass','users','briefcase','book','help'] as SiteIconName[])[i]||'home'}))}
];
const portal='https://portal.landshopnigeria.com';
const partnerWithUs='/contact';
// Owner 16 Dec (07:44): restore the realtor sign-up and sign-in link in the top-right bar as "Become a realtor".
const becomeRealtor=portal+'/?mode=signup';
const groupsByLabel=Object.fromEntries(groups.map(group=>[group.label,group]));
export default function SiteHeader(){
 const pathname=usePathname()||'/';
 const origin=useSiteOrigin();
 const [menuOpen,setMenuOpen]=useState(false);
 const [expanded,setExpanded]=useState<string|null>(null);
 const [closingGroup,setClosingGroup]=useState<string|null>(null);
 const [navVisible,setNavVisible]=useState(true);
 const navVisibleRef=useRef(true);
 const [focused,setFocused]=useState<string|null>(null);
 const [searchOpen,setSearchOpen]=useState(false);
 const [menuClosing,setMenuClosing]=useState(false);
 const closeTimer=useRef(0);
 // Round 8: the glass panel folds back up before the menu unmounts (about 380ms).
 const closeMenu=()=>{
  window.clearTimeout(closeTimer.current);
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setMenuOpen(false);setExpanded(null);return}
  setMenuClosing(true);
  closeTimer.current=window.setTimeout(()=>{setMenuOpen(false);setMenuClosing(false);setExpanded(null)},380);
 };
 const frame=useRef<HTMLDivElement>(null);
 useEffect(()=>{window.clearTimeout(closeTimer.current);setMenuClosing(false);setMenuOpen(false);setExpanded(null);setClosingGroup(null);setFocused(null);setSearchOpen(false)},[pathname]);
 // Owner round 8 (17 Dec 2026): while the mobile menu is open the page behind it does not scroll.
 useEffect(()=>{
  if(!menuOpen||!window.matchMedia('(max-width: 1050px)').matches)return;
  const html=document.documentElement,previous=html.style.overflow;html.style.overflow='hidden';
  return()=>{html.style.overflow=previous};
 },[menuOpen]);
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
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){if(menuOpenRef.current)closeMenuRef.current();else setExpanded(null)}};
  const onPointer=(event:PointerEvent)=>{if(frame.current&&!frame.current.contains(event.target as Node)){if(menuOpenRef.current)closeMenuRef.current();else setExpanded(null)}};
  window.addEventListener('keydown',onKey);
  document.addEventListener('pointerdown',onPointer);
  return()=>{window.removeEventListener('keydown',onKey);document.removeEventListener('pointerdown',onPointer)};
 },[]);
 const menuOpenRef=useRef(false);menuOpenRef.current=menuOpen;
 const closeMenuRef=useRef(closeMenu);closeMenuRef.current=closeMenu;
 const toggle=(label:string)=>{setExpanded(previous=>previous===label?null:label);setFocused(null)};
 const openHover=(label:string)=>{if(!menuOpen&&window.matchMedia('(hover: hover) and (pointer: fine)').matches){setExpanded(label);setFocused(null)}};
 const renderGroup=(group:Group)=><div className={'ls-header-group '+(expanded===group.label?'ls-group-open':'')} key={group.label} onMouseEnter={()=>openHover(group.label)}>
    <button type="button" className={'ls-header-link ls-nav-toggle '+(group.items.some(item=>pathname===item.href)?'ls-nav-active':'')} onClick={()=>toggle(group.label)} onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();setExpanded(group.label);window.requestAnimationFrame(()=>document.querySelector<HTMLAnchorElement>(menuOpen?'.ls-mobile-subnav a':'.ls-group-open .ls-company-drop a')?.focus())}}} aria-haspopup="true" aria-expanded={expanded===group.label}>
     <SiteIcon name="home" size={24} className="ls-m-icon"/><span>{group.label}</span><SiteIcon name="chevron" size={18.5}/>
    </button>
    {!menuOpen&&<ul className="ls-company-drop" aria-label={group.label}>{group.items.map(item=><li key={item.href}><Link href={item.href} aria-current={pathname===item.href?'page':undefined} onClick={()=>setExpanded(null)}>{item.title}</Link></li>)}</ul>}
    {menuOpen&&<div className={'ls-mobile-subnav'+(expanded===group.label?' is-open':'')} aria-hidden={expanded!==group.label}><div className="ls-mobile-subnav-inner">{group.items.map(item=><Link key={item.title} href={item.href} tabIndex={expanded===group.label?0:-1} aria-current={pathname===item.href?'page':undefined}><i className="ls-m-dot" aria-hidden="true"/><span>{item.title}</span></Link>)}</div></div>}
   </div>;
 return <div className={'ls-site-chrome '+(pathname==='/'&&!origin?'ls31-over-hero':'ls31-standard-page')+' '+(navVisible||menuOpen||expanded?'ls31-nav-visible':'ls31-nav-hidden')+(menuOpen?' ls-mobile-menu-open':'')+(menuClosing?' ls-mobile-menu-closing':'')} ref={frame}>
  <div className="ls-utility-bar"><div className="ls-utility-inner">
   <SocialLinks/>
   <div className="ls-global-search ls-search-icon-only"><button type="button" onClick={()=>setSearchOpen(true)} aria-label="Search Landshop" aria-haspopup="dialog" title="Search"><SiteIcon name="search" size={19}/></button></div>
   <div className="ls-utility-links"><a href={becomeRealtor}><SiteIcon name="key" size={19}/>Become a realtor</a></div>
  </div></div>
  <div className="ls-glass-wrap" onMouseLeave={()=>{if(!menuOpen)setExpanded(null)}} onBlurCapture={event=>{if(!menuOpen&&!event.currentTarget.contains(event.relatedTarget as Node|null))setExpanded(null)}}><header className="ls-glass-header">
   <Link href="/" className="ls-brand" aria-label="Landshop homepage">
    <img src="/media/logo-transparent.png" alt="Landshop" width={150} height={63} decoding="async" fetchPriority="high"/>
   </Link>
   <nav className={'ls-primary-nav '+(menuOpen?'ls-nav-mobile-open':'')} aria-label="Site navigation">
    <Link className={'ls-header-link '+(pathname==='/'&&!origin?'ls-nav-active':'')} href="/" onClick={()=>setMenuOpen(false)}><SiteIcon name="home" size={24} className="ls-m-icon"/><span>Home</span></Link>
    {groups.map(renderGroup)}
    <Link href="/insights" className={'ls-header-link '+(pathname.startsWith('/insights')?'ls-nav-active':'')} onClick={()=>setMenuOpen(false)}><SiteIcon name="bars" size={24} className="ls-m-icon"/>Insights</Link>
    <Link href="/contact" className={'ls-header-link '+(pathname==='/contact'?'ls-nav-active':'')} onClick={()=>setMenuOpen(false)}><SiteIcon name="mail" size={24} className="ls-m-icon"/>Contact Us</Link>
    <div className="ls-mobile-bottom"><a href={becomeRealtor}><SiteIcon name="user" size={24}/>Become a Realtor</a><Link href="/contact" onClick={()=>setMenuOpen(false)}><SiteIcon name="headset" size={24}/>Support</Link></div>
   </nav>
   <div className="ls-header-actions"><Link className="ls-start" href={partnerWithUs}><span>Partner with us</span><SiteIcon name="arrow" size={17}/></Link>
    <button className="ls-menu-button" type="button" aria-expanded={menuOpen} aria-label={menuOpen?'Close navigation':'Open navigation'} onClick={()=>{if(menuOpen&&!menuClosing)closeMenu();else if(!menuOpen){window.clearTimeout(closeTimer.current);setMenuClosing(false);setMenuOpen(true);setExpanded(null)}}}>
     <span className={'ls30-hamburger '+(menuOpen?'ls30-hamburger-open':'')} aria-hidden="true"><i/><i/><i/></span>
    </button>
   </div>
  </header>

  </div>
  <SiteSearch open={searchOpen} onClose={()=>setSearchOpen(false)} origin={origin}/>
 </div>;
}
