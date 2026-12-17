'use client';
import {useEffect,useRef,useState} from 'react';
import SiteIcon from './SiteIcon';

type Hit={title:string;href:string;kind:string;text:string};
/** Owner round 8 (17 Dec 2026): the header shows only a search icon; it opens this pop-up.
 * Results appear as the visitor types; Enter opens the full search page. */
export default function SiteSearch({open,onClose,origin=''}:{open:boolean;onClose:()=>void;origin?:string}){
 const [q,setQ]=useState(''),[hits,setHits]=useState<Hit[]>([]),[busy,setBusy]=useState(false),[active,setActive]=useState(-1);
 const input=useRef<HTMLInputElement>(null),back=useRef<HTMLElement|null>(null);
 useEffect(()=>{if(!open)return;back.current=document.activeElement as HTMLElement;window.setTimeout(()=>input.current?.focus(),30);
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();onClose()}};window.addEventListener('keydown',key);
  return()=>{window.removeEventListener('keydown',key);back.current?.focus?.()}},[open,onClose]);
 useEffect(()=>{const term=q.trim();if(term.length<2){setHits([]);setActive(-1);return}
  setBusy(true);const ctrl=new AbortController();const t=window.setTimeout(()=>{
   fetch(origin+'/api/site-search?q='+encodeURIComponent(term),{signal:ctrl.signal}).then(r=>r.ok?r.json():[]).then((rows:Hit[])=>{setHits(Array.isArray(rows)?rows:[]);setActive(-1)}).catch(()=>{}).finally(()=>setBusy(false))},140);
  return()=>{window.clearTimeout(t);ctrl.abort()}},[q,origin]);
 if(!open)return null;
 const url=(h:Hit)=>h.href.startsWith('/')?origin+h.href:h.href;
 const submit=()=>{const target=active>=0&&hits[active]?url(hits[active]):origin+'/search?q='+encodeURIComponent(q.trim());if(q.trim().length>=2||active>=0)window.location.href=target};
 return <div className="ls-search-pop" role="dialog" aria-modal="true" aria-label="Search Landshop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="ls-search-box">
   <form role="search" onSubmit={e=>{e.preventDefault();submit()}} className="ls-search-field">
    <SiteIcon name="search" size={22}/>
    <input ref={input} autoFocus value={q} onChange={e=>setQ(e.target.value)} type="search" placeholder="Search properties, products, guides…" maxLength={90} aria-label="Search Landshop" aria-controls="ls-search-results" aria-autocomplete="list"
     onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setActive(a=>Math.min(hits.length-1,a+1))}if(e.key==='ArrowUp'){e.preventDefault();setActive(a=>Math.max(-1,a-1))}}}/>
    <button type="button" className="ls-search-close" onClick={onClose} aria-label="Close search"><SiteIcon name="close" size={20}/></button>
   </form>
   <div id="ls-search-results" className="ls-search-results" role="listbox" aria-label="Search results">
    {q.trim().length<2?<p className="ls-search-hint">Type at least two letters, for example “Famous Gardens”, “mortgage” or “land”.</p>
     :hits.length?hits.map((h,i)=><a key={h.href} href={url(h)} role="option" aria-selected={i===active} className={i===active?'is-active':''} onMouseEnter={()=>setActive(i)}>
       <span className="ls-search-kind">{h.kind}</span><strong>{h.title}</strong><small>{h.text}</small></a>)
     :<p className="ls-search-hint">{busy?'Searching…':'No matches yet. Press Enter to search everything.'}</p>}
    {q.trim().length>=2&&<a className="ls-search-all" href={origin+'/search?q='+encodeURIComponent(q.trim())}>See all results for “{q.trim()}” <SiteIcon name="arrow" size={18.5}/></a>}
   </div>
  </div>
 </div>;
}
