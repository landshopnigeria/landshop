'use client';
/**
 * Landshop Visual Studio renderer. The public website and the Studio canvas both draw
 * block documents with this file, so what an administrator sees is what visitors get.
 * Every block is a fixed React component; stored data is cleaned again before rendering.
 */
import {createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode,type CSSProperties} from 'react';
import {blockMap,cleanTree,walk,youTubeId,safeLink,safeMedia,type StudioNode} from './schema';
import {compileStyleMap,compileAnimation,compileTokens,breakpointMax,breakpoints,googleFonts,type Breakpoint} from './styles';
import type {RichDoc,RichNode} from './richtext';
import {landshopTestimonials} from '../../../apps/website/lib/testimonials';
import {productFAQs} from '../../../apps/website/lib/landshop-faq';
import {estatePortfolio} from '../../../apps/website/lib/estate-portfolio';
import {teamMembers,type TeamMember} from '../../../apps/website/lib/team';
import {socialLinks} from '../../../apps/website/lib/social-links';

export type CmsData={faqs?:{title:string;body:string}[];testimonials?:{quote:string;name:string;location:string;image?:string}[]};
type Ctx={origin:string;editing:boolean;cms:CmsData;globals:Record<string,StudioNode[]>};
const StudioCtx=createContext<Ctx>({origin:'',editing:false,cms:{},globals:{}});
const PORTAL='https://portal.landshopnigeria.com';

/** Makes site paths absolute where the page is drawn away from the website (the Studio canvas). */
function useUrl(){const {origin}=useContext(StudioCtx);return (u:string)=>u&&u.startsWith('/')&&!u.startsWith('//')&&origin?origin+u:u}
const s=(v:unknown)=>typeof v==='string'?v:'';
const n=(v:unknown,d=0)=>typeof v==='number'&&isFinite(v)?v:d;
type Item=Record<string,unknown>;
const items=(v:unknown):Item[]=>Array.isArray(v)?v as Item[]:[];

/* ---------- Small icon set (same line style as the website's SiteIcon) ---------- */
const paths:Record<string,string>={home:'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',building:'M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M8 8h3M8 12h3M8 16h3M3 21h18',land:'M3 18l6-9 4 6 3-4 5 7zM3 21h18',chart:'M4 20V10M10 20V4M16 20v-7M22 20H2',briefcase:'M3 8h18v12H3zM8 8V5h8v3M3 13h18',users:'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',document:'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6',wallet:'M3 7h17v13H3zM3 7l13-4v4M16 13h2',key:'M14 10a4 4 0 1 0-3.5 4L4 20.5V22h3v-2h2v-2h2l1.5-1.5A4 4 0 0 0 14 10z',compass:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',calendar:'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4',help:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5',mail:'M3 5h18v14H3zM3 6l9 7 9-7',phone:'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z',pin:'M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',heart:'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',sparkles:'M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',grid:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',list:'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',camera:'M3 8h4l2-3h6l2 3h4v12H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',check:'M5 12.5l4.5 4.5L19 7',calculator:'M5 3h14v18H5zM8 7h8M8 12h2M12 12h2M16 12v5M8 16h2M12 16h2',settings:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 17 4.6l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1.7z',share:'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',arrow:'M5 12h14M13 6l6 6-6 6',external:'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',book:'M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-1 .2M20 4v14h-7',user:'M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',headset:'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',close:'M6 6l12 12M18 6L6 18',chevron:'M6 9l6 6 6-6',linkedin:'M4 9h3v11H4zM5.5 4a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM10 9h3v1.6c.5-.9 1.7-1.8 3.4-1.8 3.2 0 3.6 2.1 3.6 4.7V20h-3v-5.6c0-1.3 0-3-1.8-3s-2.2 1.4-2.2 2.9V20h-3z',facebook:'M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z',instagram:'M4 4h16v16H4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 7v.01',x:'M4 4l16 16M20 4L4 20',tiktok:'M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5M14 4c.5 2.5 2.3 4 5 4',pinterest:'M12 3a9 9 0 0 0-3.3 17.4c0-.8 0-1.9.3-2.8l1.6-6.6s-.4-.8-.4-2c0-1.9 1.1-3.3 2.5-3.3 1.2 0 1.7.9 1.7 1.9 0 1.2-.7 2.9-1.1 4.5-.3 1.3.7 2.4 2 2.4 2.4 0 4-3 4-6.6 0-2.7-1.9-4.8-5.2-4.8-3.8 0-6.1 2.8-6.1 6 0 1.1.3 1.9.8 2.5'};
export function Icon({name,size=20,label}:{name:string;size?:number;label?:string}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" role={label?'img':undefined} aria-label={label||undefined} aria-hidden={label?undefined:true}><path d={paths[name]||paths.sparkles}/></svg>;
}

/* ---------- Rich text ---------- */
function Rich({doc}:{doc:RichDoc}){
 const url=useUrl();
 const render=(node:RichNode,key:number):ReactNode=>{
  const kids=node.content?.map(render);
  switch(node.type){
   case 'text':{let el:ReactNode=node.text;for(const m of node.marks||[]){
    if(m.type==='bold')el=<strong>{el}</strong>;else if(m.type==='italic')el=<em>{el}</em>;else if(m.type==='underline')el=<u>{el}</u>;else if(m.type==='strike')el=<s>{el}</s>;else if(m.type==='code')el=<code>{el}</code>;
    else if(m.type==='link'&&safeLink(m.attrs?.href))el=<a href={url(m.attrs!.href!)} rel={m.attrs!.href!.startsWith('http')?'noopener noreferrer':undefined}>{el}</a>}
    return <span key={key}>{el}</span>}
   case 'paragraph':return <p key={key}>{kids}</p>;
   case 'heading':{const L=('h'+(node.attrs?.level||2)) as 'h2';return <L key={key}>{kids}</L>}
   case 'bulletList':return <ul key={key}>{kids}</ul>;
   case 'orderedList':return <ol key={key} start={Number(node.attrs?.start)||undefined}>{kids}</ol>;
   case 'listItem':return <li key={key}>{kids}</li>;
   case 'blockquote':return <blockquote key={key}>{kids}</blockquote>;
   case 'hardBreak':return <br key={key}/>;
   case 'horizontalRule':return <hr key={key}/>;
   default:return null;
  }
 };
 return <>{(doc?.content||[]).map(render)}</>;
}

/* ---------- Blocks ---------- */
type BlockProps={node:StudioNode;cls:string;attrs:Record<string,string|undefined>;children?:ReactNode};
function Btn({label,href,variant='primary',icon,newTab,disabled,className='',attrs}:{label:string;href:string;variant?:string;icon?:string;newTab?:boolean;disabled?:boolean;className?:string;attrs?:Record<string,string|undefined>}){
 const url=useUrl();const cls='lsb-btn lsb-btn--'+variant+' '+className;
 const inner=<><span>{label}</span>{icon?<Icon name={icon} size={18}/>:null}</>;
 if(disabled||!href)return <button type="button" className={cls} disabled={disabled} aria-disabled={disabled||undefined} {...attrs}>{inner}</button>;
 return <a className={cls} href={url(href)} target={newTab?'_blank':undefined} rel={newTab||href.startsWith('http')?'noopener noreferrer':undefined} {...attrs}>{inner}</a>;
}
function Img({src,alt,fit='cover',fx=50,fy=50,loading='lazy',className,style}:{src:string;alt:string;fit?:string;fx?:number;fy?:number;loading?:string;className?:string;style?:CSSProperties}){
 const url=useUrl();if(!src||!safeMedia(src))return <span className={'lsb-img-empty '+(className||'')} role="img" aria-label={alt||'Image'}/>;
 return <img className={className} src={url(src)} alt={alt} loading={loading==='eager'?'eager':'lazy'} decoding="async" style={{objectFit:fit as CSSProperties['objectFit'],objectPosition:fx+'% '+fy+'%',...style}}/>;
}
function Carousel({count,autoplay,interval,perView,children,label}:{count:number;autoplay:boolean;interval:number;perView:number;children:ReactNode;label:string}){
 const [i,setI]=useState(0);const {editing}=useContext(StudioCtx);const pages=Math.max(1,count-perView+1);
 useEffect(()=>{if(!autoplay||editing||pages<2)return;if(typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const t=setInterval(()=>setI(x=>(x+1)%pages),Math.max(2,interval)*1000);return()=>clearInterval(t)},[autoplay,interval,pages,editing]);
 return <div className="lsb-carousel" role="region" aria-roledescription="carousel" aria-label={label} style={{['--per' as string]:perView}}>
  <div className="lsb-track" style={{transform:'translateX(-'+(i*100/perView)+'%)'}}>{children}</div>
  {pages>1&&<div className="lsb-car-nav"><button type="button" aria-label="Previous" onClick={()=>setI(x=>(x-1+pages)%pages)}><Icon name="arrow" size={18}/></button><div className="lsb-dots">{Array.from({length:pages},(_,k)=><button type="button" key={k} aria-label={'Go to slide '+(k+1)} aria-current={k===i||undefined} onClick={()=>setI(k)}/>)}</div><button type="button" aria-label="Next" onClick={()=>setI(x=>(x+1)%pages)}><Icon name="arrow" size={18}/></button></div>}
 </div>;
}
function Accordion({list,openFirst}:{list:{title:string;body:string}[];openFirst:boolean}){
 const [open,setOpen]=useState<number>(openFirst?0:-1);
 return <div className="lsb-acc">{list.map((it,k)=><div key={k} className={'lsb-acc-item'+(open===k?' is-open':'')}><h3><button type="button" aria-expanded={open===k} onClick={()=>setOpen(open===k?-1:k)}><span>{it.title}</span><Icon name="chevron" size={18}/></button></h3><div className="lsb-acc-body" hidden={open!==k}><p>{it.body}</p></div></div>)}</div>;
}
function Tabs({list}:{list:{title:string;body:string}[]}){
 const [t,setT]=useState(0);const base=useRef('t'+Math.random().toString(36).slice(2,7)).current;
 return <div className="lsb-tabs"><div role="tablist" className="lsb-tablist">{list.map((it,k)=><button key={k} role="tab" id={base+k} type="button" aria-selected={t===k} aria-controls={base+'p'+k} tabIndex={t===k?0:-1} onClick={()=>setT(k)} onKeyDown={e=>{if(e.key==='ArrowRight')setT((t+1)%list.length);if(e.key==='ArrowLeft')setT((t-1+list.length)%list.length)}}>{it.title}</button>)}</div>
  {list.map((it,k)=><div key={k} role="tabpanel" id={base+'p'+k} aria-labelledby={base+k} hidden={t!==k} className="lsb-tabpanel"><p>{it.body}</p></div>)}</div>;
}
function Popup({p}:{p:Item}){
 const [open,setOpen]=useState(false);const {editing}=useContext(StudioCtx);const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(!d)return;if(open&&!d.open)d.showModal?.();if(!open&&d.open)d.close?.()},[open]);
 useEffect(()=>{const sec=n(p.openOnLoad);if(editing||!sec)return;const key='lsb-pop-'+s(p.title).slice(0,30);if(sessionStorage.getItem(key))return;const t=setTimeout(()=>{setOpen(true);sessionStorage.setItem(key,'1')},sec*1000);return()=>clearTimeout(t)},[p.openOnLoad,p.title,editing]);
 return <><button type="button" className="lsb-btn lsb-btn--primary" onClick={()=>setOpen(true)}>{s(p.triggerLabel)}</button>
  <dialog ref={ref} className="lsb-dialog" onClose={()=>setOpen(false)} aria-label={s(p.title)}><button type="button" className="lsb-dialog-x" aria-label="Close" onClick={()=>setOpen(false)}><Icon name="close" size={20}/></button>
   {s(p.image)&&<Img src={s(p.image)} alt="" className="lsb-dialog-img"/>}<h2>{s(p.title)}</h2><p>{s(p.body)}</p>{s(p.buttonLabel)&&<Btn label={s(p.buttonLabel)} href={s(p.href)}/>}</dialog></>;
}
function Counter({value,run}:{value:string;run:boolean}){
 const ref=useRef<HTMLSpanElement>(null);const [shown,setShown]=useState(value);
 useEffect(()=>{const m=value.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);const el=ref.current;if(!run||!m||!el||typeof IntersectionObserver==='undefined'||window.matchMedia('(prefers-reduced-motion: reduce)').matches){setShown(value);return}
  const target=Number(m[2].replace(/,/g,''));const io=new IntersectionObserver(([e])=>{if(!e.isIntersecting)return;io.disconnect();const t0=performance.now();const step=(t:number)=>{const k=Math.min(1,(t-t0)/1200);setShown(m[1]+Math.round(target*k).toLocaleString('en-NG')+m[3]);if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)});io.observe(el);return()=>io.disconnect()},[value,run]);
 return <span ref={ref}>{shown}</span>;
}
function Mortgage({p}:{p:Item}){
 const [price,setPrice]=useState(n(p.price,25e6)),[dep,setDep]=useState(n(p.deposit,30)),[rate,setRate]=useState(n(p.rate,12)),[yrs,setYrs]=useState(n(p.years,15));
 const principal=price*(1-dep/100),m=yrs*12,r=rate/1200;const monthly=m>0&&principal>0?(r>0?principal*r/(1-Math.pow(1+r,-m)):principal/m):0;
 const fmt=(x:number)=>'₦'+Math.round(x).toLocaleString('en-NG');
 return <div className="lsb-calc"><h3>{s(p.title)}</h3><div className="lsb-calc-grid">
  <label>Property price (₦)<input type="number" min={0} value={price} onChange={e=>setPrice(Math.max(0,Number(e.target.value)||0))}/></label>
  <label>Deposit (%)<input type="number" min={0} max={95} value={dep} onChange={e=>setDep(Math.max(0,Math.min(95,Number(e.target.value)||0)))}/></label>
  <label>Interest per year (%)<input type="number" min={0} max={60} step={0.5} value={rate} onChange={e=>setRate(Math.max(0,Math.min(60,Number(e.target.value)||0)))}/></label>
  <label>Years<input type="number" min={1} max={30} value={yrs} onChange={e=>setYrs(Math.max(1,Math.min(30,Number(e.target.value)||1)))}/></label></div>
  <div className="lsb-calc-out" aria-live="polite"><span>Estimated monthly payment</span><strong>{fmt(monthly)}</strong><small>Loan {fmt(principal)} over {yrs} years. An estimate only, not an offer.</small></div></div>;
}
function SiteTeam({columns}:{columns:string}){
 const {origin}=useContext(StudioCtx);const [people,setPeople]=useState<TeamMember[]>(teamMembers);
 useEffect(()=>{let gone=false;fetch((origin||'')+'/api/site-team').then(r=>r.ok?r.json():null).then((rows:unknown)=>{if(gone||!Array.isArray(rows)||!rows.length)return;
  // The website API returns cleaned TeamMember objects; accept only well-formed ones.
  const ok=(rows as TeamMember[]).filter(x=>x&&typeof x.name==='string'&&typeof x.role==='string').map(x=>({...x,photo:safeMedia(x.photo)?x.photo:undefined,socials:Array.isArray(x.socials)?x.socials:[]}));if(ok.length)setPeople(ok)}).catch(()=>{});return()=>{gone=true}},[origin]);
 return <TeamGrid columns={columns} people={people.map(x=>({photo:x.photo||'',name:x.name,role:x.role,bio:x.bio,linkedin:x.socials.find(z=>z.platform==='linkedin')?.url||''}))}/>;
}
function TeamGrid({columns,people}:{columns:string;people:Item[]}){
 return <div className="lsb-cards" style={{['--cols' as string]:columns}}>{people.map((x,k)=><article key={k} className="lsb-card lsb-person">{s(x.photo)?<Img src={s(x.photo)} alt={s(x.name)} className="lsb-person-img"/>:<span className="lsb-person-img lsb-img-empty" aria-hidden/>}<div className="lsb-card-body"><h3>{s(x.name)}</h3><p className="lsb-muted">{s(x.role)}</p>{s(x.bio)&&<p>{s(x.bio)}</p>}{safeLink(x.linkedin)&&s(x.linkedin)&&<a href={s(x.linkedin)} rel="noopener noreferrer" target="_blank" aria-label={s(x.name)+' on LinkedIn'}><Icon name="linkedin" size={18}/></a>}</div></article>)}</div>;
}

function renderBlock({node,cls,attrs,children}:BlockProps):ReactNode{
 const p=node.props;
 switch(node.type){
  case 'section':{const Tag=(['section','div','header','aside'].includes(s(p.tag))?s(p.tag):'section') as 'section';const mw=s(p.maxWidth)||'1240px';
   return <Tag className={cls} id={s(p.anchor)||undefined} {...attrs}>{s(p.backgroundVideo)&&<BgVideo src={s(p.backgroundVideo)}/>}<div className="lsb-inner" style={{maxWidth:mw==='none'?'none':mw}}>{children}</div></Tag>}
  case 'container':{const Tag=(['div','article','nav'].includes(s(p.tag))?s(p.tag):'div') as 'div';return s(p.href)?<LinkBox href={s(p.href)} cls={cls} attrs={attrs}>{children}</LinkBox>:<Tag className={cls} {...attrs}>{children}</Tag>}
  case 'columns':return <div className={cls} {...attrs}>{children}</div>;
  case 'column':return <div className={cls} {...attrs}>{children}</div>;
  case 'heading':{const L=(['h1','h2','h3','h4'].includes(s(p.level))?s(p.level):'h2') as 'h2';return <L className={cls} {...attrs} data-studio-text="text">{s(p.text)}</L>}
  case 'paragraph':return <p className={cls} {...attrs} data-studio-text="text">{s(p.text)}</p>;
  case 'richtext':return <div className={cls+' lsb-rich'} {...attrs}><Rich doc={p.doc as RichDoc}/></div>;
  case 'image':{const img=<Img src={s(p.src)} alt={s(p.alt)} fit={s(p.fit)} fx={n(p.focalX,50)} fy={n(p.focalY,50)} loading={s(p.loading)}/>;const body=s(p.href)?<a href={s(p.href)}>{img}</a>:img;
   return <figure className={cls} {...attrs}>{body}{s(p.caption)&&<figcaption>{s(p.caption)}</figcaption>}</figure>}
  case 'video':return <div className={cls} {...attrs}><Video p={p}/></div>;
  case 'button':return <Btn label={s(p.label)} href={s(p.href)} variant={s(p.variant)} icon={s(p.icon)} newTab={p.newTab===true} disabled={p.disabled===true} className={cls} attrs={attrs}/>;
  case 'icon':return <span className={cls} {...attrs}><Icon name={s(p.name)} size={n(p.size,28)} label={s(p.label)}/></span>;
  case 'divider':return <hr className={cls} {...attrs}/>;
  case 'spacer':return <div className={cls} aria-hidden {...attrs}/>;
  case 'list':{const L=p.style==='number'?'ol':'ul';return <L className={cls+' lsb-list lsb-list--'+s(p.style)} {...attrs}>{items(p.items).map((it,k)=><li key={k}>{p.style==='check'&&<Icon name="check" size={18}/>}<span>{s(it.text)}</span></li>)}</L>}
  case 'badge':return <span className={cls} {...attrs}>{s(p.label)}</span>;
  case 'gallery':return <div className={cls} {...attrs}><Gallery list={items(p.images)} columns={s(p.columns)} lightbox={p.lightbox===true}/></div>;
  case 'slider':{const slides=items(p.slides);const per=Number(p.perView)||1;
   return <div className={cls} {...attrs}><Carousel count={slides.length} autoplay={p.autoplay===true} interval={n(p.interval,6)} perView={per} label="Slides">{slides.map((sl,k)=><div key={k} className={'lsb-slide'+(per===1?' lsb-slide--full':'')}><Img src={s(sl.image)} alt="" loading={k===0?'eager':'lazy'}/><div className="lsb-slide-text">{s(sl.title)&&<h3>{s(sl.title)}</h3>}{s(sl.text)&&<p>{s(sl.text)}</p>}{s(sl.buttonLabel)&&<Btn label={s(sl.buttonLabel)} href={s(sl.buttonHref)}/>}</div></div>)}</Carousel></div>}
  case 'testimonials':return <div className={cls} {...attrs}><Testimonials p={p}/></div>;
  case 'propertyCards':return <div className={cls} {...attrs}><div className="lsb-cards" style={{['--cols' as string]:s(p.columns)}}>{items(p.items).map((it,k)=><Card key={k} image={s(it.image)} title={s(it.title)} href={s(it.href)} tag={s(it.tag)}><p className="lsb-muted"><Icon name="pin" size={15}/> {s(it.location)}</p>{s(it.price)&&<p className="lsb-price">{s(it.price)}</p>}</Card>)}</div></div>;
  case 'projectCards':{const list=p.source==='site'?estatePortfolio.map(e=>({image:e.images[0]?.src||'',title:e.name,text:e.strapline,href:'/projects/'+e.slug})):items(p.items);
   return <div className={cls} {...attrs}><div className="lsb-cards" style={{['--cols' as string]:s(p.columns)}}>{list.map((it,k)=><Card key={k} image={s(it.image)} title={s(it.title)} href={s(it.href)}><p>{s(it.text)}</p></Card>)}</div></div>}
  case 'team':return <div className={cls} {...attrs}>{p.source==='site'?<SiteTeam columns={s(p.columns)}/>:<TeamGrid columns={s(p.columns)} people={items(p.items)}/>}</div>;
  case 'stats':return <div className={cls+' lsb-stats'} {...attrs}>{items(p.items).map((it,k)=><div key={k} className="lsb-stat"><strong><Counter value={s(it.value)} run={p.countUp===true}/></strong><span>{s(it.label)}</span></div>)}</div>;
  case 'pricing':return <div className={cls+' lsb-pricing'} {...attrs}>{items(p.plans).map((pl,k)=><article key={k} className={'lsb-plan'+(pl.highlight?' is-featured':'')}><h3>{s(pl.name)}</h3><p className="lsb-plan-price">{s(pl.price)}</p><p className="lsb-muted">{s(pl.period)}</p><ul className="lsb-list lsb-list--check">{s(pl.features).split('\n').filter(Boolean).map((f,j)=><li key={j}><Icon name="check" size={16}/><span>{f}</span></li>)}</ul>{s(pl.buttonLabel)&&<Btn label={s(pl.buttonLabel)} href={s(pl.href)} variant={pl.highlight?'primary':'outline'}/>}</article>)}</div>;
  case 'cta':return <div className={cls+' lsb-cta'} {...attrs}><div><h2>{s(p.title)}</h2>{s(p.text)&&<p>{s(p.text)}</p>}</div><div className="lsb-cta-actions">{s(p.buttonLabel)&&<Btn label={s(p.buttonLabel)} href={s(p.href)} icon="arrow"/>}{s(p.secondaryLabel)&&<Btn label={s(p.secondaryLabel)} href={s(p.secondaryHref)} variant="outline"/>}</div></div>;
  case 'accordion':return <div className={cls} {...attrs}><FaqList p={p}/></div>;
  case 'tabs':return <div className={cls} {...attrs}><Tabs list={items(p.items).map(x=>({title:s(x.title),body:s(x.body)}))}/></div>;
  case 'popup':return <div className={cls} {...attrs}><Popup p={p}/></div>;
  case 'map':{const lat=n(p.lat,6.4386),lng=n(p.lng,3.5326),z=Math.round(n(p.zoom,14));const d=0.02*Math.pow(2,14-z);
   return <div className={cls+' lsb-map'} {...attrs}><iframe title={'Map: '+s(p.label)} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin" src={'https://www.openstreetmap.org/export/embed.html?bbox='+(lng-d)+','+(lat-d/2)+','+(lng+d)+','+(lat+d/2)+'&layer=mapnik&marker='+lat+','+lng}/></div>}
  case 'social':return <div className={cls+' lsb-social lsb-social--'+s(p.shape)} {...attrs}>{socialLinks.map(x=>x.url?<a key={x.platform} href={x.url} target="_blank" rel="noopener noreferrer" aria-label={'Landshop on '+x.label}><Icon name={x.platform} size={18}/></a>:<span key={x.platform} aria-label={x.label} role="img"><Icon name={x.platform} size={18}/></span>)}</div>;
  case 'formLauncher':return <div className={cls} {...attrs}>{s(p.title)&&<h2 className="lsb-block-title">{s(p.title)}</h2>}<div className="lsb-cards" style={{['--cols' as string]:String(Math.min(4,Math.max(1,items(p.forms).length)))}}>{items(p.forms).map((f,k)=><a key={k} className="lsb-card lsb-form-card" href={PORTAL+'/applications'+(s(f.slug)?'/'+s(f.slug):'')}><Icon name="document" size={24}/><h3>{s(f.label)}</h3><p>{s(f.text)}</p><span className="lsb-link">Start <Icon name="arrow" size={16}/></span></a>)}</div></div>;
  case 'contactBlock':return <div className={cls+' lsb-contact'} {...attrs}><h2>{s(p.title)}</h2><ul>{s(p.phone)&&<li><Icon name="phone" size={18}/><a href={'tel:'+s(p.phone).replace(/[^+\d]/g,'')}>{s(p.phone)}</a></li>}{s(p.email)&&<li><Icon name="mail" size={18}/><a href={'mailto:'+s(p.email)}>{s(p.email)}</a></li>}{s(p.address)&&<li><Icon name="pin" size={18}/><span>{s(p.address)}</span></li>}</ul><Btn label={s(p.buttonLabel)||'Contact Us'} href="/contact"/></div>;
  case 'roadmap':return <ol className={cls+' lsb-roadmap'} {...attrs}>{items(p.steps).map((st,k)=><li key={k} className={'is-'+s(st.status)}><span className="lsb-dot" aria-hidden/><div><small>{s(st.date)}</small><h3>{s(st.title)}</h3><p>{s(st.text)}</p><span className="lsb-sr">{st.status==='done'?'Done':st.status==='current'?'In progress':'Planned'}</span></div></li>)}</ol>;
  case 'propertySearch':return <form className={cls+' lsb-search'} role="search" action="/search" method="get" {...attrs}><label className="lsb-sr" htmlFor={'q'+node.id}>Search</label><Icon name="search" size={20}/><input id={'q'+node.id} name="q" type="search" placeholder={s(p.placeholder)}/><button type="submit" className="lsb-btn lsb-btn--primary">{s(p.buttonLabel)}</button></form>;
  case 'investment':return <div className={cls+' lsb-invest'} {...attrs}><div><h2>{s(p.title)}</h2><p>{s(p.text)}</p></div><dl>{items(p.items).map((it,k)=><div key={k}><dt>{s(it.label)}</dt><dd>{s(it.value)}</dd></div>)}</dl>{s(p.note)&&<p className="lsb-small">{s(p.note)}</p>}</div>;
  case 'mortgageCalculator':return <div className={cls} {...attrs}><Mortgage p={p}/></div>;
  case 'referral':return <div className={cls+' lsb-referral'} {...attrs}><Icon name="share" size={28}/><h2>{s(p.title)}</h2><p>{s(p.text)}</p><Btn label={s(p.buttonLabel)} href={PORTAL+'/?mode=signup'}/></div>;
  case 'realtors':return <div className={cls} {...attrs}><div className="lsb-cards" style={{['--cols' as string]:'4'}}>{items(p.items).map((r,k)=><article key={k} className="lsb-card lsb-person">{s(r.photo)?<Img src={s(r.photo)} alt={s(r.name)} className="lsb-person-img"/>:<span className="lsb-person-img lsb-img-empty" aria-hidden/>}<div className="lsb-card-body"><h3>{s(r.name)}</h3><p className="lsb-muted">{s(r.area)}</p>{s(r.phone)&&<a href={'tel:'+s(r.phone).replace(/[^+\d]/g,'')}>{s(r.phone)}</a>}</div></article>)}{!items(p.items).length&&<p className="lsb-muted">Add realtors in the inspector.</p>}</div></div>;
  default:return null;
 }
}
function LinkBox({href,cls,attrs,children}:{href:string;cls:string;attrs:Record<string,string|undefined>;children:ReactNode}){const url=useUrl();return <a className={cls+' lsb-linkbox'} href={url(href)} {...attrs}>{children}</a>}
function Card({image,title,href,tag,children}:{image:string;title:string;href:string;tag?:string;children?:ReactNode}){
 const url=useUrl();
 return <article className="lsb-card"><div className="lsb-card-media"><Img src={image} alt={title}/>{tag&&<span className="lsb-tag">{tag}</span>}</div><div className="lsb-card-body"><h3>{href?<a href={url(href)}>{title}</a>:title}</h3>{children}</div></article>;
}
function BgVideo({src}:{src:string}){const url=useUrl();if(!safeMedia(src)||!src)return null;return <video className="lsb-bgvideo" src={url(src)} autoPlay muted loop playsInline aria-hidden/>}
function Video({p}:{p:Item}){
 const url=useUrl();const src=s(p.src);const yt=youTubeId(src);
 if(yt)return <iframe className="lsb-video" title={s(p.title)||'Video'} src={'https://www.youtube-nocookie.com/embed/'+yt+(p.autoplay?'?autoplay=1&mute=1':'')} loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>;
 if(!src)return <span className="lsb-img-empty" role="img" aria-label="Video not chosen yet"/>;
 return <video className="lsb-video" src={url(src)} poster={s(p.poster)?url(s(p.poster)):undefined} controls={p.controls===true} autoPlay={p.autoplay===true} muted={p.autoplay===true} loop={p.loop===true} playsInline title={s(p.title)}/>;
}
function Gallery({list,columns,lightbox}:{list:Item[];columns:string;lightbox:boolean}){
 const [open,setOpen]=useState<number|null>(null);const url=useUrl();const {editing}=useContext(StudioCtx);
 return <><div className="lsb-gallery" style={{['--cols' as string]:columns}}>{list.map((im,k)=><figure key={k}>{lightbox&&!editing?<button type="button" onClick={()=>setOpen(k)} aria-label={'Open '+(s(im.alt)||'image')}><Img src={s(im.src)} alt={s(im.alt)}/></button>:<Img src={s(im.src)} alt={s(im.alt)}/>}{s(im.caption)&&<figcaption>{s(im.caption)}</figcaption>}</figure>)}</div>
  {open!==null&&list[open]&&<div className="lsb-lightbox" role="dialog" aria-modal="true" aria-label="Image viewer" onClick={()=>setOpen(null)} onKeyDown={e=>{if(e.key==='Escape')setOpen(null)}}><button type="button" className="lsb-dialog-x" aria-label="Close" autoFocus onClick={()=>setOpen(null)}><Icon name="close" size={22}/></button><img src={url(s(list[open].src))} alt={s(list[open].alt)}/></div>}</>;
}
function Testimonials({p}:{p:Item}){
 const {cms}=useContext(StudioCtx);const url=useUrl();
 const list:Item[]=p.source==='site'?(cms.testimonials?.length?cms.testimonials:landshopTestimonials.map(t=>({quote:t.quote,name:t.name,location:t.location}))):items(p.items);
 const cards=list.map((t,k)=><figure key={k} className="lsb-quote">{s(t.image)&&<img src={url(s(t.image))} alt="" loading="lazy"/>}<blockquote>“{s(t.quote)}”</blockquote><figcaption><strong>{s(t.name)}</strong><span>{s(t.location)}</span></figcaption></figure>);
 return p.layout==='carousel'?<Carousel count={cards.length} autoplay interval={7} perView={2} label="Testimonials">{cards.map((c,k)=><div key={k} className="lsb-slide">{c}</div>)}</Carousel>:<div className="lsb-cards" style={{['--cols' as string]:'3'}}>{cards}</div>;
}
function FaqList({p}:{p:Item}){
 const {cms}=useContext(StudioCtx);const src=s(p.source);
 const list=src==='custom'?items(p.items).map(x=>({title:s(x.title),body:s(x.body)})):src==='cms'?(cms.faqs||[]):(productFAQs[src as 'develop']||[]).map(f=>({title:f.question,body:f.answer}));
 return <Accordion list={list} openFirst={p.openFirst===true}/>;
}

/* ---------- CSS ---------- */
export const baseCSS=`
.lsb-root{--cols:3}
.lsb-root *,.lsb-root *::before,.lsb-root *::after{box-sizing:border-box}
.lsb-root .lsb-inner{margin:0 auto;width:100%;display:flex;flex-direction:column;gap:24px}
.lsb-section{position:relative;overflow:hidden}
.lsb-bgvideo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}.lsb-section>.lsb-inner{position:relative;z-index:1}
.lsb-heading{margin:0;line-height:1.15;letter-spacing:-.01em}.lsb-paragraph{margin:0;line-height:1.7}
h1.lsb-heading{font-size:var(--ls-size-h1)}h2.lsb-heading{font-size:var(--ls-size-h2)}h3.lsb-heading{font-size:var(--ls-size-h3)}h4.lsb-heading{font-size:var(--ls-size-h4)}
.lsb-rich>:first-child{margin-top:0}.lsb-rich a{color:var(--ls-color-orange)}
.lsb-image{margin:0;overflow:hidden}.lsb-image img{display:block;width:100%;height:100%;border-radius:inherit}.lsb-image figcaption{font-size:13px;color:var(--ls-color-muted);margin-top:8px}
.lsb-img-empty{display:block;min-height:160px;background:repeating-linear-gradient(45deg,#edf8f4,#edf8f4 10px,#e2f1ea 10px,#e2f1ea 20px);border-radius:inherit}
.lsb-video{display:block;width:100%;height:100%;border:0;border-radius:inherit}
.lsb-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;cursor:pointer;line-height:1.2;transition:background-color .25s ease,color .25s ease,transform .25s ease,box-shadow .25s ease;font-family:inherit}
.lsb-btn:disabled{opacity:.5;cursor:not-allowed}.lsb-btn:focus-visible{outline:3px solid #f26b10;outline-offset:2px}
.lsb-icon{display:inline-flex}
.lsb-divider{border:0}
.lsb-list{list-style:none;padding:0;margin:0;display:grid;gap:10px}.lsb-list li{display:flex;gap:10px;align-items:flex-start}.lsb-list--check svg{color:var(--ls-color-primary);flex:none;margin-top:2px}
ol.lsb-list{list-style:decimal;padding-left:20px}ol.lsb-list li{display:list-item}ul.lsb-list--bullet{list-style:disc;padding-left:20px}ul.lsb-list--bullet li{display:list-item}
.lsb-badge{display:inline-block}
.lsb-cards,.lsb-gallery{display:grid;grid-template-columns:repeat(var(--cols,3),minmax(0,1fr));gap:20px}
.lsb-card{background:#fff;border:1px solid var(--ls-color-line);border-radius:var(--ls-radius-md);overflow:hidden;display:flex;flex-direction:column;color:inherit;text-decoration:none}
.lsb-card-media{position:relative;aspect-ratio:4/3;background:#edf8f4}.lsb-card-media img{width:100%;height:100%;display:block}
.lsb-card-body{padding:16px 18px;display:flex;flex-direction:column;gap:6px}.lsb-card h3{margin:0;font-size:18px}.lsb-card h3 a{color:inherit;text-decoration:none}.lsb-card p{margin:0;font-size:14px;line-height:1.6}
.lsb-tag{position:absolute;top:12px;left:12px;background:var(--ls-color-orange);color:#fff;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px}
.lsb-muted{color:var(--ls-color-muted)}.lsb-price{font-weight:700;color:var(--ls-color-deep)}.lsb-small{font-size:12px;color:var(--ls-color-muted)}
.lsb-person-img{display:block;width:100%;aspect-ratio:1/1;object-fit:cover}
.lsb-gallery figure{margin:0}.lsb-gallery button{all:unset;cursor:zoom-in;display:block}.lsb-gallery img{width:100%;aspect-ratio:4/3;display:block;border-radius:var(--ls-radius-md)}.lsb-gallery figcaption{font-size:13px;color:var(--ls-color-muted);margin-top:6px}
.lsb-lightbox{position:fixed;inset:0;background:rgba(10,20,17,.88);display:grid;place-items:center;z-index:1000;padding:24px}.lsb-lightbox img{max-width:92vw;max-height:86vh;border-radius:8px}
.lsb-carousel{position:relative;overflow:hidden}.lsb-track{display:flex;transition:transform .6s cubic-bezier(.22,1,.36,1)}.lsb-slide{flex:0 0 calc(100% / var(--per,1));padding:0 8px}
.lsb-slide--full{position:relative;padding:0;min-height:420px}.lsb-slide--full img{position:absolute;inset:0;width:100%;height:100%}.lsb-slide--full .lsb-slide-text{position:relative;z-index:1;padding:64px 6%;max-width:640px;color:#fff;display:flex;flex-direction:column;gap:12px;background:linear-gradient(90deg,rgba(7,63,52,.85),rgba(7,63,52,0));min-height:420px;justify-content:center}
.lsb-slide-text h3{margin:0;font-size:28px}.lsb-slide-text p{margin:0}
.lsb-slide:not(.lsb-slide--full) img{width:100%;aspect-ratio:4/3;border-radius:var(--ls-radius-md)}
.lsb-car-nav{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:14px}.lsb-car-nav>button{width:38px;height:38px;border-radius:999px;border:1px solid var(--ls-color-line);background:#fff;display:grid;place-items:center;cursor:pointer;color:var(--ls-color-deep)}.lsb-car-nav>button:first-child svg{transform:rotate(180deg)}
.lsb-dots{display:flex;gap:6px}.lsb-dots button{width:8px;height:8px;border-radius:99px;border:0;background:#c9ddd5;padding:0;cursor:pointer}.lsb-dots button[aria-current]{background:var(--ls-color-orange);width:22px}
.lsb-quote{margin:0;background:#fff;border:1px solid var(--ls-color-line);border-radius:var(--ls-radius-md);padding:22px;display:flex;flex-direction:column;gap:12px}.lsb-quote img{width:48px;height:48px;border-radius:99px;object-fit:cover}.lsb-quote blockquote{margin:0;line-height:1.7}.lsb-quote figcaption{display:flex;flex-direction:column;font-size:14px}.lsb-quote figcaption span{color:var(--ls-color-muted)}
.lsb-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:20px}.lsb-stat{display:flex;flex-direction:column;gap:4px}.lsb-stat strong{font-size:40px;line-height:1;color:var(--ls-color-deep)}.lsb-stat span{color:var(--ls-color-muted);font-size:14px}
.lsb-pricing{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px}.lsb-plan{border:1px solid var(--ls-color-line);border-radius:var(--ls-radius-lg);padding:26px;display:flex;flex-direction:column;gap:10px;background:#fff}.lsb-plan.is-featured{border:2px solid var(--ls-color-orange);box-shadow:var(--ls-shadow-md)}.lsb-plan h3,.lsb-plan p{margin:0}.lsb-plan-price{font-size:24px;font-weight:700;color:var(--ls-color-deep)}.lsb-plan .lsb-btn{margin-top:auto}
.lsb-cta{display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap}.lsb-cta h2{margin:0 0 6px;font-size:30px}.lsb-cta p{margin:0;opacity:.9}.lsb-cta-actions{display:flex;gap:12px;flex-wrap:wrap}
.lsb-acc{display:flex;flex-direction:column;border-top:1px solid var(--ls-color-line)}.lsb-acc-item{border-bottom:1px solid var(--ls-color-line)}.lsb-acc h3{margin:0}.lsb-acc button{all:unset;box-sizing:border-box;width:100%;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 0;font-weight:600;cursor:pointer}.lsb-acc button:focus-visible{outline:2px solid #f26b10}.lsb-acc svg{transition:transform .25s}.lsb-acc .is-open svg{transform:rotate(180deg)}.lsb-acc-body p{margin:0 0 16px;line-height:1.7;color:var(--ls-color-muted)}
.lsb-tablist{display:flex;gap:4px;border-bottom:1px solid var(--ls-color-line);flex-wrap:wrap}.lsb-tablist button{all:unset;padding:10px 14px;cursor:pointer;font-weight:600;color:var(--ls-color-muted);border-bottom:2px solid transparent;margin-bottom:-1px}.lsb-tablist button[aria-selected=true]{color:var(--ls-color-deep);border-color:var(--ls-color-orange)}.lsb-tablist button:focus-visible{outline:2px solid #f26b10}.lsb-tabpanel{padding:16px 0}.lsb-tabpanel p{margin:0;line-height:1.7}
.lsb-dialog{border:0;border-radius:var(--ls-radius-lg);padding:28px;max-width:min(520px,92vw);box-shadow:var(--ls-shadow-lg);animation:ls-fx-zoom-in .3s ease}.lsb-dialog::backdrop{background:rgba(10,20,17,.55)}.lsb-dialog h2{margin:0 0 8px}.lsb-dialog-x{position:absolute;top:10px;right:10px;background:none;border:0;cursor:pointer;color:inherit}.lsb-lightbox .lsb-dialog-x{color:#fff}.lsb-dialog-img{width:100%;border-radius:var(--ls-radius-md);margin-bottom:12px}
.lsb-map iframe{width:100%;height:100%;border:0;border-radius:inherit;display:block}
.lsb-social{display:flex;gap:10px}.lsb-social a,.lsb-social span{display:grid;place-items:center;width:38px;height:38px;color:var(--ls-color-deep);border:1px solid var(--ls-color-line);background:#fff}.lsb-social--circle a,.lsb-social--circle span{border-radius:99px}.lsb-social--square a,.lsb-social--square span{border-radius:8px}.lsb-social--plain a,.lsb-social--plain span{border:0;background:none;width:auto}
.lsb-form-card{padding:20px;gap:8px;transition:box-shadow .25s,transform .25s}.lsb-form-card svg{color:var(--ls-color-orange)}.lsb-form-card:hover{box-shadow:var(--ls-shadow-md);transform:translateY(-2px)}.lsb-link{display:inline-flex;align-items:center;gap:6px;color:var(--ls-color-orange);font-weight:600;margin-top:auto}.lsb-block-title{margin:0 0 16px}
.lsb-contact ul{list-style:none;padding:0;margin:12px 0 18px;display:grid;gap:10px}.lsb-contact li{display:flex;gap:10px;align-items:center}.lsb-contact svg{color:var(--ls-color-primary)}.lsb-contact a{color:inherit}
.lsb-roadmap{list-style:none;margin:0;padding:0 0 0 18px;border-left:2px solid var(--ls-color-line);display:grid;gap:22px}.lsb-roadmap li{position:relative;display:flex}.lsb-roadmap .lsb-dot{position:absolute;left:-26px;top:4px;width:14px;height:14px;border-radius:99px;background:#fff;border:2px solid var(--ls-color-line)}.lsb-roadmap .is-done .lsb-dot{background:var(--ls-color-primary);border-color:var(--ls-color-primary)}.lsb-roadmap .is-current .lsb-dot{background:var(--ls-color-orange);border-color:var(--ls-color-orange)}.lsb-roadmap h3{margin:2px 0 4px;font-size:17px}.lsb-roadmap p{margin:0;color:var(--ls-color-muted)}.lsb-roadmap small{color:var(--ls-color-orange);font-weight:600}
.lsb-search{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--ls-color-line);border-radius:var(--ls-radius-pill);padding:6px 6px 6px 18px}.lsb-search input{flex:1;border:0;outline:0;font:inherit;min-width:0;background:none}.lsb-search svg{color:var(--ls-color-muted)}
.lsb-invest{display:grid;grid-template-columns:1.2fr 1fr;gap:28px;align-items:start}.lsb-invest h2{margin:0 0 8px}.lsb-invest dl{margin:0;display:grid;gap:10px}.lsb-invest dl div{display:flex;justify-content:space-between;border-bottom:1px solid var(--ls-color-line);padding:8px 0}.lsb-invest dt{color:var(--ls-color-muted)}.lsb-invest dd{margin:0;font-weight:700}.lsb-invest .lsb-small{grid-column:1/-1}
.lsb-calc{background:#fff;border:1px solid var(--ls-color-line);border-radius:var(--ls-radius-lg);padding:24px;display:grid;gap:16px}.lsb-calc h3{margin:0}.lsb-calc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.lsb-calc label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ls-color-muted)}.lsb-calc input{font:inherit;padding:10px 12px;border:1px solid var(--ls-color-line);border-radius:8px;color:var(--ls-color-charcoal)}.lsb-calc-out{background:var(--ls-color-charcoal);color:#fff;border-radius:var(--ls-radius-md);padding:16px 18px;display:flex;flex-direction:column;gap:4px}.lsb-calc-out strong{font-size:30px}.lsb-calc-out small{opacity:.75}
.lsb-referral{display:flex;flex-direction:column;align-items:flex-start;gap:10px}.lsb-referral svg{color:var(--ls-color-orange)}.lsb-referral h2,.lsb-referral p{margin:0}
.lsb-linkbox{color:inherit;text-decoration:none}
.lsb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:1024px){.lsb-cards,.lsb-gallery{grid-template-columns:repeat(min(var(--cols,3),2),minmax(0,1fr))}.lsb-invest{grid-template-columns:1fr}}
@media (max-width:640px){.lsb-cards,.lsb-gallery{grid-template-columns:1fr}.lsb-calc-grid{grid-template-columns:1fr}.lsb-slide{flex-basis:100%}.lsb-cta h2{font-size:24px}}
`;
/** All CSS for a tree: element styles, responsive visibility, column stacking, animations. */
export function compileTreeCSS(nodes:StudioNode[],editing=false){
 const out:string[]=[];
 walk(nodes,node=>{
  const cls='.lsb-root .lsb-'+node.id;
  if(node.style)out.push(compileStyleMap(cls,node.style));
  if(node.type==='columns'){const stack=node.props.stackOn;const q=stack==='tablet'?breakpointMax.tablet:stack==='mobile'?breakpointMax.mobile:0;if(q)out.push('@media (max-width:'+q+'px){'+cls+'{grid-template-columns:minmax(0,1fr)!important}}')}
  for(const bp of breakpoints){if(!node.hidden?.[bp])continue;const rule=editing?cls+'{opacity:.35;outline:1px dashed #9bb3aa}':cls+'{display:none!important}';
   if(bp==='desktop')out.push(editing?'@media (min-width:1281px){'+rule+'}':'@media (min-width:1281px){'+rule+'}');else{const lower=bp==='laptop'?breakpointMax.tablet:bp==='tablet'?breakpointMax.mobile:0;out.push('@media (max-width:'+breakpointMax[bp as Exclude<Breakpoint,'desktop'>]+'px)'+(lower?' and (min-width:'+(lower+1)+'px)':'')+'{'+rule+'}')}}
  if(node.animation||node.effects)out.push(compileAnimation(cls,node.animation||null,node.effects));
 });
 return out.filter(Boolean).join('\n');
}
export function fontLinks(css:string){const used=googleFonts.filter(f=>css.includes('"'+f+'"'));return used.length?'https://fonts.googleapis.com/css2?'+used.map(f=>'family='+f.replace(/ /g,'+')+':wght@400;500;600;700;800').join('&')+'&display=swap':''}

/* ---------- Node + root ---------- */
function NodeView({node,editing}:{node:StudioNode;editing:boolean}):ReactNode{
 const {globals}=useContext(StudioCtx);
 if(node.globalRef){const g=globals[node.globalRef];return g?<>{g.map(c=><NodeView key={c.id} node={c} editing={false}/>)}</>:null}
 const def=blockMap[node.type];if(!def)return null;
 const cls='lsb lsb-'+node.type+' lsb-'+node.id;
 const attrs:Record<string,string|undefined>={};
 if(editing){attrs['data-studio-id']=node.id;if(node.locked)attrs['data-studio-locked']='true'}
 if(node.animation?.trigger==='scroll')attrs['data-ls-anim']='scroll';
 if(node.animation?.trigger==='click')attrs['data-ls-anim']='click';
 const children=def.container?(node.children||[]).map(c=><NodeView key={c.id} node={c} editing={editing}/>):undefined;
 const empty=editing&&def.container&&!(node.children||[]).length?<div className="lsb-drop-empty" data-studio-empty={node.id}>Drop blocks here</div>:null;
 return renderBlock({node,cls,attrs,children:<>{children}{empty}</>});
}
export type RenderProps={tree:unknown;tokens?:unknown;editing?:boolean;origin?:string;cms?:CmsData;globals?:Record<string,unknown>;trusted?:boolean;className?:string};
export default function StudioRenderer({tree,tokens,editing=false,origin='',cms={},globals={},trusted=false,className=''}:RenderProps){
 const nodes=useMemo(()=>trusted?tree as StudioNode[]:cleanTree(tree),[tree,trusted]);
 const globalTrees=useMemo(()=>Object.fromEntries(Object.entries(globals).map(([k,v])=>[k,cleanTree(v)])),[globals]);
 const css=useMemo(()=>compileTreeCSS(nodes,editing),[nodes,editing]);
 const tokenCSS=useMemo(()=>compileTokens(tokens),[tokens]);
 const root=useRef<HTMLDivElement>(null);
 const fonts=fontLinks(css+tokenCSS);
 // Scroll and click animations.
 useEffect(()=>{const el=root.current;if(!el)return;const targets=Array.from(el.querySelectorAll('[data-ls-anim="scroll"]'));
  if(typeof IntersectionObserver==='undefined'){targets.forEach(t=>t.classList.add('ls-in'));return}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('ls-in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});targets.forEach(t=>io.observe(t));
  const click=(e:Event)=>{const t=(e.target as Element).closest('[data-ls-anim="click"]');if(t){t.classList.remove('ls-clicked');void (t as HTMLElement).offsetWidth;t.classList.add('ls-clicked')}};el.addEventListener('click',click);
  return()=>{io.disconnect();el.removeEventListener('click',click)}},[nodes]);
 return <StudioCtx.Provider value={{origin,editing,cms,globals:globalTrees}}>
  {fonts&&<link rel="stylesheet" href={fonts}/>}
  <style data-studio-css>{baseCSS+'\n'+tokenCSS+'\n'+css}</style>
  <div ref={root} className={'lsb-root '+className}>{nodes.map(nd=><NodeView key={nd.id} node={nd} editing={editing}/>)}</div>
 </StudioCtx.Provider>;
}
