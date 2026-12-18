'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {commandNavigation} from './navigation';
import AdminIcon,{type AdminIconName} from './AdminIcon';
// Rebuilt admin shell (16 Dec 2026): Landshop deep green, orange, charcoal and mint.
// Class names keep the cc- prefix so existing pages (editor, workflow canvas) still fit.
const TABS:[string,string,AdminIconName][]=[['Home','/admin','grid'],['Inbox','/admin/inbox','inbox'],['Customers','/admin/customers','users'],['Applications','/admin/applications','document']];
export default function CommandWorkspace({children,email,allowed=null}:{children:React.ReactNode;email:string;allowed?:string[]|null}){
 const [compact,setCompact]=useState(false),[mobile,setMobile]=useState(false),[focus,setFocus]=useState(false),[search,setSearch]=useState(''),[open,setOpen]=useState(false),[groups,setGroups]=useState<Record<string,boolean>>({}),[pending,setPending]=useState(''),[searchOpen,setSearchOpen]=useState(false);
 const path=usePathname(),router=useRouter(),input=useRef<HTMLInputElement>(null);
 const nav=useMemo(()=>allowed?commandNavigation.map(g=>({...g,items:g.items.filter(([,href])=>href==='/admin'||allowed.some(p=>href===p||href.startsWith(p+'/')))})).filter(g=>g.items.length):commandNavigation,[allowed]);
 const items=useMemo(()=>nav.flatMap(g=>g.items.map(([name,href,icon])=>({name,href,icon,group:g.group}))),[nav]);
 const current=items.filter(x=>path===x.href||(x.href!=='/admin'&&path.startsWith(x.href+'/'))).sort((a,b)=>b.href.length-a.href.length)[0];
 const matches=items.filter(x=>!search.trim()||(x.name+' '+x.group).toLowerCase().includes(search.trim().toLowerCase())).slice(0,8);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(true);input.current?.focus()}if(e.key==='Escape'){setOpen(false);setMobile(false)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[]);
 useEffect(()=>{setMobile(false);setOpen(false);setPending('');if(path.startsWith('/admin/automation'))setCompact(true)},[path]);
 useEffect(()=>{const listener=(e:Event)=>setFocus((e as CustomEvent).detail===true);window.addEventListener('landshop-canvas-focus',listener);return()=>window.removeEventListener('landshop-canvas-focus',listener)},[]);
 useEffect(()=>{document.body.style.overflow=mobile?'hidden':'';return()=>{document.body.style.overflow=''}},[mobile]);
 // Phones (18 Dec 2026): the menu opens with only the current section expanded, so 45 links do not fill the screen.
 useEffect(()=>{if(!mobile)return;setGroups(Object.fromEntries(nav.map(g=>[g.group,g.group!==(current?.group||'Overview')])))},[mobile]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{setSearchOpen(false)},[path]);
 /* Phones show table rows as cards: give unlabelled cells their column heading (cheap, batched per frame). */
 useEffect(()=>{const phone=window.matchMedia('(max-width:760px)');let frame=0;const label=()=>{frame=0;if(!phone.matches)return;document.querySelectorAll<HTMLTableElement>('.la-table').forEach(t=>{const heads=Array.from(t.querySelectorAll('thead th')).map(h=>h.textContent?.trim()||'');if(!heads.some(Boolean))return;t.querySelectorAll('tbody tr').forEach(r=>Array.from(r.children).forEach((c,i)=>{if(!c.hasAttribute('data-label')&&heads[i])c.setAttribute('data-label',heads[i])}))})};const queue=()=>{if(!frame)frame=requestAnimationFrame(label)};queue();phone.addEventListener('change',queue);const watch=new MutationObserver(queue);watch.observe(document.body,{childList:true,subtree:true});return()=>{watch.disconnect();phone.removeEventListener('change',queue);if(frame)cancelAnimationFrame(frame)}},[]);
 const initials=(email.split('@')[0].replace(/[^a-z]/gi,'').slice(0,2)||'LS').toUpperCase();
 return <div className={'cc-workspace la-admin '+(compact?'cc-compact ':'')+(focus?'cc-focus ':'')+(mobile?'cc-mobile-open ':'')+(searchOpen?'cc-search-open':'')}>
 {mobile&&<button className="cc-scrim" onClick={()=>setMobile(false)} aria-label="Close navigation"/>}
 <aside className="cc-sidebar" aria-label="Admin navigation">
  <Link href="/admin" className="cc-brand" aria-label="Landshop admin dashboard"><img src="/media/logo-transparent.png" width="74" height="45" alt="Landshop"/><span>ADMIN<small>Landshop Nigeria</small></span></Link>
  <nav aria-label="Admin sections">{nav.map(g=><section key={g.group}>
   <button type="button" className="cc-nav-group-toggle" aria-expanded={!groups[g.group]} onClick={()=>setGroups(v=>({...v,[g.group]:!v[g.group]}))}><span>{g.group}</span><span aria-hidden="true">{groups[g.group]?'+':'−'}</span></button>
   {!groups[g.group]&&g.items.map(([name,href,icon])=><Link prefetch={false} onClick={()=>{if(current?.href!==href)setPending(name)}} key={href} title={name} href={href} aria-current={current?.href===href?'page':undefined}><span className="cc-nav-icon" aria-hidden="true"><AdminIcon name={icon} size={18}/></span><span className="cc-nav-label">{name}</span></Link>)}
  </section>)}</nav>
  <div className="cc-sidebar-foot"><Link href="/staff?workspace=personal">Personal staff workspace →</Link><button type="button" className="la-collapse" onClick={()=>setCompact(v=>!v)} aria-label={compact?'Expand sidebar':'Collapse sidebar'}><AdminIcon name="chevron" size={16} style={{transform:compact?'rotate(-90deg)':'rotate(90deg)'}}/>{compact?'':' Collapse'}</button></div>
 </aside>
 <div className="cc-main">
  {pending&&<div role="status" className="la-progress" aria-label={'Opening '+pending}/>}
  <header className="cc-topbar">
   <button className="cc-menu" onClick={()=>setMobile(v=>!v)} aria-label="Open navigation" aria-expanded={mobile}><AdminIcon name="menu" size={20}/></button>
   <button className="cc-desktop-collapse" aria-label={compact?'Expand navigation':'Collapse navigation'} onClick={()=>setCompact(v=>!v)}><AdminIcon name="chevron" size={18} style={{transform:compact?'rotate(-90deg)':'rotate(90deg)'}}/></button>
   <span className="cc-crumb">{current?.group||'Admin'} <span aria-hidden="true">/</span> <strong>{current?.name||'Record details'}</strong></span>
   <button type="button" className="cc-search-toggle" aria-label={searchOpen?'Close search':'Search admin pages'} aria-expanded={searchOpen} onClick={()=>{setSearchOpen(v=>!v);if(!searchOpen)requestAnimationFrame(()=>input.current?.focus())}}><AdminIcon name={searchOpen?'close':'search'} size={19}/></button>
   <div className="cc-search" role="search">
    <AdminIcon name="search" size={17} className="la-search-icon"/><input ref={input} aria-label="Search admin pages" placeholder="Search pages…" value={search} onFocus={()=>setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false),150)} onChange={e=>{setSearch(e.target.value);setOpen(true)}} onKeyDown={e=>{if(e.key==='Enter'&&matches[0]){router.push(matches[0].href);setOpen(false);setSearch('')}}}/><kbd>Ctrl K</kbd>
    {open&&<div className="cc-search-results">{matches.length?matches.map(x=><Link href={x.href} key={x.href} onClick={()=>{setOpen(false);setSearch('')}}>{x.name}<small>{x.group}</small></Link>):<p>No page matches “{search}”.</p>}</div>}
   </div>
   <div className="cc-account"><a className="la-site-link" href="https://www.landshopnigeria.com/" target="_blank" rel="noreferrer">View website <AdminIcon name="external" size={15}/></a><span className="cc-avatar" title={email} aria-label={'Signed in as '+email}>{initials}</span></div>
  </header>
  {focus&&<button className="cc-exit-focus" onClick={()=>{setFocus(false);window.dispatchEvent(new CustomEvent('landshop-canvas-restore'))}}>↙ Exit full canvas</button>}
  <div className="cc-page" key={path}>{children}</div>
 </div>
 {/* Phones: the four most used areas sit one tap away at the bottom; everything else is in Menu. */}
 <nav className="la-tabbar" aria-label="Quick links">
  {TABS.filter(([,href])=>items.some(x=>x.href===href)).map(([name,href,icon])=><Link key={href} href={href} prefetch={false} aria-current={current?.href===href?'page':undefined} onClick={()=>{if(current?.href!==href)setPending(name)}}><AdminIcon name={icon} size={20}/><span>{name}</span></Link>)}
  <button type="button" onClick={()=>setMobile(v=>!v)} aria-expanded={mobile}><AdminIcon name="menu" size={20}/><span>Menu</span></button>
 </nav>
 </div>
}
