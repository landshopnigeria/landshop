'use client';
/**
 * Places published Visual Studio sections on coded pages. A section's placement names the page,
 * an anchor ('' = the page body, 'section-N' = the Nth block of the page, 'id:xyz' = an element id)
 * and a position (start, end, before, after). Header, footer and newsletter strip are never targets.
 */
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {usePathname} from 'next/navigation';
import StudioRenderer,{type CmsData} from '../../../packages/shared/studio/Renderer';
import type {StudioNode,Placement} from '../../../packages/shared/studio/schema';
type Section={id:string;placement:Placement|null;tree:StudioNode[]};
type Data={sections:Section[];globals:Record<string,StudioNode[]>;tokens:unknown;cms:CmsData};
/** The page's own content root: the <main> after the breadcrumb, else the first content block. */
export function pageRoot(doc:Document):Element|null{
 const kids=Array.from(doc.body.children).filter(e=>!['SCRIPT','STYLE','NEXT-ROUTE-ANNOUNCER','FOOTER','BUTTON','NOSCRIPT','TEMPLATE'].includes(e.tagName)&&!e.matches('.ls-site-chrome,.ls-crumb-band,.ls24-newsletter-section,[data-studio-slot],.ls-scroll-dir')&&!e.querySelector(':scope > header'));
 return kids.find(e=>e.tagName==='MAIN')||kids.find(e=>e.querySelector('main'))?.querySelector('main')||kids[0]||null;
}
export function anchorElement(doc:Document,anchor:string):Element|null{
 const root=pageRoot(doc);if(!root)return null;
 if(!anchor)return root;
 const m=anchor.match(/^section-(\d{1,3})$/);if(m)return root.children[Number(m[1])-1]||null;
 if(anchor.startsWith('id:')){const el=doc.getElementById(anchor.slice(3));return el&&!el.closest('header,footer,.ls24-newsletter-section')?el:null}
 return null;
}
export default function StudioSlots(){
 const path=usePathname();const [data,setData]=useState<Data|null>(null);const [hosts,setHosts]=useState<Record<string,HTMLElement>>({});
 useEffect(()=>{let gone=false;setData(null);setHosts({});
  fetch('/api/studio?route='+encodeURIComponent(path)).then(r=>r.ok?r.json():null).then((d:Data|null)=>{if(!gone&&d&&Array.isArray(d.sections))setData(d)}).catch(()=>{});
  return()=>{gone=true}},[path]);
 useEffect(()=>{if(!data?.sections.length)return;const made:Record<string,HTMLElement>={};
  const place=()=>{for(const s of data.sections){if(made[s.id]?.isConnected)continue;const p=s.placement;if(!p)continue;const target=anchorElement(document,p.anchor||'');if(!target)continue;
   const host=document.createElement('div');host.dataset.studioSlot=s.id;
   if(p.position==='start')target.prepend(host);else if(p.position==='before')target.before(host);else if(p.position==='after')target.after(host);else target.append(host);
   made[s.id]=host}
   setHosts({...made})};
  place();const t=setTimeout(place,400);
  return()=>{clearTimeout(t);Object.values(made).forEach(h=>h.remove())}},[data]);
 if(!data)return null;
 return <>{data.sections.map(s=>hosts[s.id]?createPortal(<StudioRenderer tree={s.tree} tokens={data.tokens??undefined} cms={data.cms} globals={data.globals} trusted={false}/>,hosts[s.id],s.id):null)}</>;
}
