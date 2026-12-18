'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import {type SiteEdit,safeContentURL,publicContentRoute,parsePageStyle,pageStyleCSS} from '../../../../../packages/shared/content-model';
import ExportRecords from '../reports/ExportRecords';
import MediaLibrary from './MediaLibrary';
import './website-editor.css';

/**
 * Website editor, owner round 4 (16 Dec 2026): a full-screen studio.
 * Left: collapsible pages and layers sidebar. Centre: the live page, click anything to edit it.
 * Right: the inspector for text, links, images (from the media library), colours, spacing and layout.
 */
const db=()=>createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true}});
const SITE='https://www.landshopnigeria.com';
function selector(el:Element){const parts:string[]=[];let node:Element|null=el;while(node&&node!==node.ownerDocument.body){const tag=node.tagName.toLowerCase();const siblings=node.parentElement?Array.from(node.parentElement.children).filter(x=>x.tagName===node!.tagName):[];parts.unshift(tag+':nth-of-type('+(siblings.indexOf(node)+1)+')');node=node.parentElement}return 'body > '+parts.join(' > ')}
// Pages stream their content into hidden blocks that a script moves into place; scripts never run here, so do it ourselves.
function settle(doc:Document){doc.querySelectorAll('div[hidden][id^="S:"]').forEach(div=>{const slot=doc.getElementById('B:'+div.id.slice(2));if(slot){slot.replaceWith(...Array.from(div.childNodes))}else div.removeAttribute('hidden');div.remove()});return doc}
/** Owner rule: header, hero slider, newsletter strip and footer keep their design (text edits only); the contact page and its form are never changed. */
const PROTECTED='header,footer,nav,.ls-site-chrome,.ls24-newsletter-section,.ls24-global-footer,.hero-v16,.ls-v23-hero';
const PROTECTED_ROUTES=['/contact'];
function catalog(html:string,route:string){const doc=settle(new DOMParser().parseFromString(html,'text/html'));const rows:SiteEdit[]=[];for(const el of Array.from(doc.body.querySelectorAll('*'))){if(el.closest('script,style,noscript,template,input,textarea,select,form'))continue;const textOnly=PROTECTED_ROUTES.includes(route)||!!el.closest(PROTECTED);if(!textOnly&&['MAIN','SECTION','ARTICLE','DIV','H1','H2','H3','P','A','BUTTON','IMG','VIDEO','HEADER','FOOTER','NAV','UL','LI','SPAN','STRONG','SMALL','LABEL'].includes(el.tagName))rows.push({route,selector:selector(el),kind:'style',node_index:0,original:el.getAttribute('style')||'',replacement:'{"base":{}}',state:'draft',version:0});if(!textOnly&&['VIDEO','SOURCE'].includes(el.tagName)&&el.getAttribute('src'))rows.push({route,selector:selector(el),kind:'video',node_index:0,original:el.getAttribute('src')!,replacement:el.getAttribute('src')!,state:'draft',version:0});if(!textOnly&&el.tagName==='IMG'&&el.getAttribute('src'))rows.push({route,selector:selector(el),kind:'image',node_index:0,original:el.getAttribute('src')!,replacement:el.getAttribute('src')!,state:'draft',version:0});if(!textOnly&&el.tagName==='A'&&el.getAttribute('href'))rows.push({route,selector:selector(el),kind:'link',node_index:0,original:el.getAttribute('href')!,replacement:el.getAttribute('href')!,state:'draft',version:0});Array.from(el.childNodes).forEach((n,i)=>{if(n.nodeType===3&&n.nodeValue?.trim())rows.push({route,selector:selector(el),kind:'text',node_index:i,original:n.nodeValue,replacement:n.nodeValue,state:'draft',version:0})})}return rows.slice(0,8000)}
const pages:[string,string][]=[['/','Home'],['/about','About us'],['/company/vision-mission','Vision and mission'],['/company/team','Our team'],['/company/careers','Career'],['/develop','Develop'],['/incubate','Incubate'],['/grow','Grow'],['/loan-calculator','Loan calculator'],['/projects','Projects'],['/insights','Insights'],['/contact','Contact Us']];
const kindLabel:Record<string,string>={text:'Text',link:'Link',image:'Image',video:'Video',style:'Colours and layout'};
const groups:[string,string[]][]=[['Colours',['color','background-color']],['Background & gradient',['background','background-size','background-position','background-repeat','background-attachment']],['Typography',['font-size','font-weight','font-family','font-style','line-height','letter-spacing','text-align','text-transform','text-decoration','text-shadow']],['Spacing',['padding','margin','gap']],['Borders & shadow',['border-radius','border','border-width','border-style','border-color','box-shadow','outline']],['Effects',['opacity','transform','filter','backdrop-filter','cursor']],['Motion & animation',['animation','animation-timeline','transition']],['Layout',['display','flex-direction','flex-wrap','align-items','justify-content','grid-template-columns','width','max-width','min-width','height','min-height','overflow','order']]];
const choices:Record<string,string[]>={'text-align':['left','center','right','justify'],display:['block','flex','grid','inline-block','none'],'flex-direction':['row','column','row-reverse','column-reverse'],'flex-wrap':['nowrap','wrap'],'align-items':['flex-start','center','flex-end','stretch'],'justify-content':['flex-start','center','flex-end','space-between','space-around'],'font-weight':['400','500','600','700','800'],'font-style':['normal','italic'],'text-transform':['none','uppercase','capitalize','lowercase'],'text-decoration':['none','underline'],'border-style':['solid','dashed','dotted','none'],'background-repeat':['no-repeat','repeat'],'background-attachment':['scroll','fixed'],overflow:['visible','hidden','auto'],cursor:['pointer','default']};
// Ready-made values in Landshop colours; every field still accepts a typed value.
const presets:Record<string,[string,string][]>={
 background:[['Deep green gradient','linear-gradient(135deg, #073f34 0%, #2ba47a 100%)'],['Orange gradient','linear-gradient(135deg, #f26b10 0%, #ffb47c 100%)'],['Mint fade','linear-gradient(180deg, #ffffff 0%, #edf8f4 100%)'],['Charcoal to green','linear-gradient(135deg, #1d2925 0%, #073f34 100%)'],['Green glow','radial-gradient(circle at 20% 20%, #2ba47a 0%, #073f34 65%)'],['Moving brand colours (use with “Moving gradient”)','linear-gradient(120deg, #073f34, #2ba47a, #f26b10, #073f34)']],
 'background-size':[['Cover','cover'],['Contain','contain'],['Wide (for moving gradients)','200% 200%']],
 'background-position':[['Centre','center'],['Top','top'],['Bottom','bottom']],
 'text-shadow':[['Soft','0 2px 8px rgba(0,0,0,0.25)'],['Strong','0 3px 14px rgba(0,0,0,0.45)']],
 'border-radius':[['Square','0'],['Small','8px'],['Medium','16px'],['Large','24px'],['Pill / circle','999px']],
 border:[['Thin line','1px solid #dde9e3'],['Green line','2px solid #2ba47a'],['Orange line','2px solid #f26b10']],
 'box-shadow':[['None','none'],['Soft','0 4px 14px rgba(7,63,52,0.08)'],['Medium','0 10px 30px rgba(7,63,52,0.14)'],['Strong','0 18px 48px rgba(7,63,52,0.24)'],['Orange glow','0 10px 30px rgba(242,107,16,0.35)']],
 opacity:[['Full','1'],['Soft','0.85'],['Faded','0.6']],
 transform:[['Lift','translateY(-6px)'],['Grow','scale(1.05)'],['Lift and grow','translateY(-4px) scale(1.03)'],['Press','scale(0.97)'],['Tilt','rotate(-2deg)'],['None','none']],
 filter:[['Brighter','brightness(1.1)'],['Richer colour','saturate(1.3)'],['Black and white','grayscale(1)'],['Soft blur','blur(2px)'],['Drop shadow','drop-shadow(0 8px 16px rgba(0,0,0,0.2))']],
 'backdrop-filter':[['Frosted glass','blur(12px)'],['Strong glass','blur(24px)']],
 animation:[['Fade in','ls-fx-fade-in 0.8s ease-out both'],['Fade up','ls-fx-fade-up 0.8s ease-out both'],['Fade down','ls-fx-fade-down 0.8s ease-out both'],['Slide in from right','ls-fx-slide-left 0.8s ease-out both'],['Slide in from left','ls-fx-slide-right 0.8s ease-out both'],['Zoom in','ls-fx-zoom-in 0.7s ease-out both'],['Float (loops)','ls-fx-float 4s ease-in-out infinite'],['Pulse (loops)','ls-fx-pulse 2.4s ease-in-out infinite'],['Orange glow (loops)','ls-fx-glow 2.5s ease-in-out infinite'],['Moving gradient (loops)','ls-fx-gradient-shift 10s ease infinite'],['Slow spin (loops)','ls-fx-spin 12s linear infinite'],['Shake twice','ls-fx-shake 0.5s ease 2']],
 'animation-timeline':[['Play when the page opens','auto'],['Play when scrolled into view','view()']],
 transition:[['Smooth everything','all 0.3s ease'],['Lift and shadow','transform 0.3s ease, box-shadow 0.3s ease'],['Colour change','background-color 0.3s ease, color 0.3s ease'],['Slow fade','opacity 0.6s ease']]
};
const help:Record<string,string>={animation:'Add delay by typing it after the duration, e.g. “ls-fx-fade-up 0.8s ease-out 0.3s both”. Visitors who ask for less motion will not see animations.','animation-timeline':'“Scrolled into view” works in Chrome, Edge and Safari; other browsers play it on open.',transition:'Makes hover and click changes animate smoothly. Set it on “All screens”.',background:'Gradients and colours. For a photo, use Background image below.'};
const swatches=['#f26b10','#007a60','#073f34','#e8f4ee','#141816','#2c302e','#ffffff','#24332c'];
const label=(row:SiteEdit)=>row.kind==='style'?row.selector.split(' > ').slice(-1)[0].replace(/:nth-of-type\(\d+\)/,''):row.original.trim().slice(0,70);

export default function WebsiteEditor({demoHTML,demoRoute,demoBase}:{demoHTML?:Record<string,string>;demoRoute?:string;demoBase?:string}={}){
 const demo=Boolean(demoHTML);const ORIGIN=demoBase||SITE;
 const [route,setRoute]=useState(demoRoute||'/'),[loaded,setLoaded]=useState(''),[rows,setRows]=useState<SiteEdit[]>([]),[saved,setSaved]=useState<SiteEdit[]>([]),[active,setActive]=useState<SiteEdit|null>(null);
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[snapshotHTML,setSnapshotHTML]=useState(''),[preview,setPreview]=useState('');
 const [device,setDevice]=useState('100%'),[breakpoint,setBreakpoint]=useState('base'),[leftOpen,setLeftOpen]=useState(true),[leftTab,setLeftTab]=useState<'pages'|'layers'>('pages'),[media,setMedia]=useState(false),[bgPick,setBgPick]=useState(false);
 const frame=useRef<HTMLIFrameElement>(null),scroll=useRef(0),activeRef=useRef<SiteEdit|null>(null),rowsRef=useRef<SiteEdit[]>([]),savedRef=useRef<SiteEdit[]>([]);
 activeRef.current=active;rowsRef.current=rows;savedRef.current=saved;
 useEffect(()=>{window.dispatchEvent(new CustomEvent('landshop-canvas-focus',{detail:true}));return()=>{window.dispatchEvent(new CustomEvent('landshop-canvas-focus',{detail:false}))}},[]);
 const load=useCallback(async(target:string)=>{setBusy(true);setMessage('');setActive(null);try{
  if(!publicContentRoute(target))throw Error('Enter a public page path such as /about.');
  let html='';let edits:SiteEdit[]=[];
  if(demoHTML){html=demoHTML[target]||'';if(!html)throw Error('This page is not in the preview.')}
  else{const [snapshot,result]=await Promise.all([fetch('/api/admin/content/snapshot?route='+encodeURIComponent(target)),db().from('landshop_site_content').select('*').eq('route',target).order('updated_at',{ascending:false})]);const body=await snapshot.json();if(!snapshot.ok||!body.html)throw Error(body.error||'Page unavailable');if(result.error)throw Error(result.error.message);html=body.html;edits=result.data||[]}
  scroll.current=0;setSnapshotHTML(html);setRows(catalog(html,target));setSaved(edits);setLoaded(target);setRoute(target);setMessage('Click any text, image or section on the page to edit it.')
 }catch(e){setMessage(e instanceof Error?e.message:'Unable to load page.')}finally{setBusy(false)}},[demoHTML]);
 useEffect(()=>{void load(demoRoute||'/')},[load,demoRoute]);
 // What the selected item looked like when it was picked: switching away with changes saves them as a draft first.
 const baseline=useRef('');
 const pick=useCallback((row:SiteEdit)=>{const prev=activeRef.current;
  if(prev&&prev.replacement!==baseline.current&&!(prev.selector===row.selector&&prev.kind===row.kind&&prev.node_index===row.node_index))void saveRow(prev,'draft',true);
  const change=savedRef.current.find(s=>s.selector===row.selector&&s.kind===row.kind&&s.node_index===row.node_index);const next={...row,...change,reason:''};baseline.current=next.replacement;setActive(next)
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 async function save(state:SiteEdit['state']){if(!active)return;const ok=await saveRow(active,state,false);if(ok){baseline.current=ok.replacement;setActive(ok)}}
 /** Saves one change. The database keeps a reason with every revision; when none is typed, a plain one is written for you. */
 async function saveRow(row:SiteEdit,state:SiteEdit['state'],quiet:boolean):Promise<SiteEdit|null>{const active={...row};setBusy(true);if(!quiet)setMessage('');try{
  const auto=(state==='published'?'Published ':state==='archived'?'Restored original ':'Edited ')+kindLabel[active.kind].toLowerCase()+' on '+active.route;
  const typed=(active.reason||'').trim();active.reason=typed.length>=10?typed:typed?typed+' ('+auto+')':auto;
  if(active.kind==='style'&&!parsePageStyle(active.replacement))throw Error('One of the style values is not allowed. Use plain values such as #f26b10, 24px, center, a gradient preset or an animation preset.');
  if(!['text','style'].includes(active.kind)&&!safeContentURL(active.replacement,active.kind as 'link'|'image'|'video'))throw Error('Use a website path or an image from the media library.');
  let updated:SiteEdit={...active,state,version:active.version+1};
  if(!demo){const {data,error}=await db().rpc('landshop_site_content_save',{p_route:active.route,p_selector:active.selector,p_kind:active.kind,p_node:active.node_index,p_original:active.original,p_replacement:active.replacement,p_state:state,p_expected:active.version,p_reason:active.reason});if(error)throw Error(error.message);updated={...active,...data}}
  setSaved(s=>[updated,...s.filter(x=>!(x.selector===updated.selector&&x.kind===updated.kind&&x.node_index===updated.node_index))]);
  setMessage(demo?'Preview only: nothing was saved.':quiet?'Your last change was kept as a draft.':state==='published'?'Published. It is live now: reload the page on the website to see it.':state==='archived'?'Original content restored.':'Draft saved. The website is unchanged.');
  return updated
 }catch(e){setMessage(e instanceof Error?e.message:'Save failed.');return null}finally{setBusy(false)}}
 /** Publishes every draft on this page in one go. */
 async function publishDrafts(){const list=savedRef.current.filter(x=>x.state==='draft'&&x.route===loaded);if(!list.length)return;
  if(activeRef.current&&activeRef.current.replacement!==baseline.current){const a=await saveRow(activeRef.current,'draft',true);if(a){baseline.current=a.replacement;setActive(a)}}
  let n=0;const done:SiteEdit[]=[];for(const row of savedRef.current.filter(x=>x.state==='draft'&&x.route===loaded)){const r=await saveRow({...row,reason:''},'published',true);if(r){n++;done.push(r)}}
  setMessage(n===list.length?n+' change'+(n===1?' is':'s are')+' live now.':n+' of '+list.length+' published. Reload the page and try the rest again.');
  const a=activeRef.current;if(a){const fresh=done.find(s=>s.selector===a.selector&&s.kind===a.kind&&s.node_index===a.node_index);if(fresh){baseline.current=fresh.replacement;setActive({...fresh,reason:''})}}}
 const drafts=saved.filter(x=>x.state==='draft'&&x.route===loaded).length;
 const dirtyActive=!!active&&active.replacement!==baseline.current;
 // Keyboard: Ctrl+S saves a draft, Ctrl+Enter publishes, Esc closes the panel. Works inside the page preview too.
 const keyRef=useRef<(e:KeyboardEvent)=>void>(()=>{});
 keyRef.current=e=>{const mod=e.ctrlKey||e.metaKey;const k=e.key.toLowerCase();
  if(mod&&k==='s'){e.preventDefault();if(activeRef.current)void save('draft');return}
  if(mod&&k==='enter'){e.preventDefault();if(activeRef.current)void save('published');return}
  if(k==='escape'&&activeRef.current&&!(e.target as HTMLElement|null)?.closest?.('.we-modal,[role="dialog"]')){const prev=activeRef.current;if(prev.replacement!==baseline.current)void saveRow(prev,'draft',true);setActive(null)}};
 useEffect(()=>{const h=(e:KeyboardEvent)=>keyRef.current(e);window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)},[]);
 useEffect(()=>{const h=(e:BeforeUnloadEvent)=>{if(dirtyActive){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h)},[dirtyActive]);
 // Build the preview document: page snapshot + published edits + the edit in progress. Scripts never run.
 useEffect(()=>{if(!snapshotHTML)return;const timer=setTimeout(()=>{const doc=settle(new DOMParser().parseFromString(snapshotHTML,'text/html'));doc.querySelectorAll('script,iframe,object,embed').forEach(n=>n.remove());// The dashboard's security policy blocks <base>, so page paths are made absolute instead.
  const abs=(v:string)=>v.startsWith('/')&&!v.startsWith('//')?ORIGIN+v:v;
  doc.querySelectorAll('[href],[src],[poster]').forEach(el=>{for(const a of ['href','src','poster']){const v=el.getAttribute(a);if(v)el.setAttribute(a,abs(v))}});
  doc.querySelectorAll('[srcset]').forEach(el=>el.setAttribute('srcset',el.getAttribute('srcset')!.split(',').map(part=>{const [u,...rest]=part.trim().split(/\s+/);return [abs(u),...rest].join(' ')}).join(', ')));
  doc.querySelectorAll('[style]').forEach(el=>el.setAttribute('style',el.getAttribute('style')!.replace(/url\((['"]?)(\/[^'")]+)\1\)/g,(_m,q,u)=>'url('+q+ORIGIN+u+q+')')));
  doc.querySelectorAll('style').forEach(el=>{el.textContent=(el.textContent||'').replace(/url\((['"]?)(\/[^/'")][^'")]*)\1\)/g,(_m,q,u)=>'url('+q+ORIGIN+u+q+')')});
  const hl=doc.createElement('style');hl.textContent='[data-we-hover]{outline:2px dashed #f26b10!important;outline-offset:2px;cursor:pointer}[data-we-active]{outline:3px solid #f26b10!important;outline-offset:2px}*{transition:none!important;animation:none!important}.r4-reveal{opacity:1!important;transform:none!important}';doc.head.appendChild(hl);
  const edits=[...saved.filter(x=>x.state==='published'),...(active?[active]:[])];
  for(const x of edits){try{const el=doc.querySelector(x.selector);if(!el)continue;if(x.kind==='style'){const tag=doc.createElement('style');tag.textContent=pageStyleCSS(x.selector,x.replacement);doc.head.appendChild(tag)}else if(x.kind==='text'){const n=el.childNodes[x.node_index];if(n?.nodeType===3)n.nodeValue=x.replacement}else if(safeContentURL(x.replacement,x.kind)){el.setAttribute(x.kind==='link'?'href':'src',x.replacement);if(x.kind==='image')el.removeAttribute('srcset')}}catch{}}
  if(active){try{doc.querySelector(active.selector)?.setAttribute('data-we-active','')}catch{}}
  setPreview('<!doctype html>'+doc.documentElement.outerHTML)},140);return()=>clearTimeout(timer)},[snapshotHTML,loaded,active,saved,ORIGIN]);
 // Click to select inside the preview.
 const attach=useCallback(()=>{const d=frame.current?.contentDocument;const w=frame.current?.contentWindow;if(!d||!w)return;w.scrollTo(0,scroll.current);
  w.addEventListener('scroll',()=>{scroll.current=w.scrollY},{passive:true});
  d.addEventListener('keydown',e=>keyRef.current(e));
  let last:Element|null=null;
  d.addEventListener('mouseover',e=>{const t=e.target as Element;if(last)last.removeAttribute('data-we-hover');if(t&&t!==d.body){t.setAttribute('data-we-hover','');last=t}});
  d.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const t=e.target as Element;if(!t||t===d.body)return;const sel=selector(t);const all=rowsRef.current.filter(r=>r.selector===sel);
   const row=all.find(r=>r.kind==='image')||all.find(r=>r.kind==='text')||all.find(r=>r.kind==='link')||all.find(r=>r.kind==='style');
   if(row){pick(row);setLeftTab('layers')}},true);
 },[pick]);
 const related=useMemo(()=>active?rows.filter(r=>r.selector===active.selector):[],[active,rows]);
 const parent=useMemo(()=>{if(!active)return null;const sel=active.selector.split(' > ');if(sel.length<3)return null;const p=sel.slice(0,-1).join(' > ');return rows.find(r=>r.selector===p&&r.kind==='style')||null},[active,rows]);
 const visible=rows.filter(x=>(filter==='all'||x.kind===filter)&&(x.selector+' '+x.original+' '+x.replacement).toLowerCase().includes(query.toLowerCase()));
 const style=active?.kind==='style'?parsePageStyle(active.replacement)||{base:{}}:null;
 const setProp=(k:string,v:string)=>{if(!active)return;const j=parsePageStyle(active.replacement)||{base:{}};j[breakpoint]={...j[breakpoint]};if(v)j[breakpoint][k]=v;else delete j[breakpoint][k];setActive({...active,replacement:JSON.stringify(j)})};
 const val=(k:string)=>style?.[breakpoint]?.[k]||'';
 return <div className={'we-studio'+(leftOpen?'':' we-left-closed')+(active?' we-right-open':'')}>
  <header className="we-bar">
   <button type="button" className="we-icon-btn" onClick={()=>setLeftOpen(v=>!v)} aria-label={leftOpen?'Collapse sidebar':'Open sidebar'} aria-expanded={leftOpen}>{leftOpen?'⟨':'☰'}</button>
   <img src="/media/logo-transparent.png" alt="Landshop" width={98} height={40} className="we-logo"/>
   <form className="we-route" onSubmit={e=>{e.preventDefault();void load(route)}}><select aria-label="Page" value={pages.some(p=>p[0]===route)?route:''} onChange={e=>{if(e.target.value)void load(e.target.value)}}><option value="">Other page…</option>{pages.map(([p,n])=><option key={p} value={p}>{n}</option>)}</select><input aria-label="Page path" value={route} onChange={e=>setRoute(e.target.value)} maxLength={300}/><button className="we-btn" disabled={busy}>{busy?'Loading…':'Open'}</button></form>
   <div className="we-devices" role="group" aria-label="Screen size">{[['100%','Desktop'],['820px','Tablet'],['390px','Mobile']].map(([w,n])=><button type="button" key={w} className={device===w?'on':''} aria-pressed={device===w} onClick={()=>setDevice(w)}>{n}</button>)}</div>
   {drafts>0&&!demo&&<button type="button" className="we-btn" disabled={busy} onClick={()=>void publishDrafts()} title="Make every draft change on this page live">Publish {drafts} draft{drafts===1?'':'s'}</button>}
   <button type="button" className="we-btn we-btn-ghost" onClick={()=>setMedia(true)}>Media library</button>
   <a className="we-btn we-btn-ghost" target="_blank" rel="noreferrer" href={SITE+(publicContentRoute(loaded)?loaded:'/')}>View website ↗</a>
  </header>
  {message&&<p className="we-toast" role="status">{message}</p>}
  <div className="we-body">
   <aside className="we-left" aria-label="Pages and layers">
    <div className="we-tabs" role="tablist"><button role="tab" aria-selected={leftTab==='pages'} onClick={()=>setLeftTab('pages')}>Pages</button><button role="tab" aria-selected={leftTab==='layers'} onClick={()=>setLeftTab('layers')}>Layers</button></div>
    {leftTab==='pages'?<nav className="we-pages">{pages.map(([p,n])=><button key={p} type="button" className={loaded===p?'on':''} onClick={()=>void load(p)}><span>{n}</span><small>{p}</small></button>)}</nav>
    :<div className="we-layers"><input aria-label="Search this page" placeholder="Search words or links…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Show" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Everything</option><option value="text">Text</option><option value="link">Links</option><option value="image">Images</option><option value="video">Videos</option><option value="style">Colours and layout</option></select>
     <p className="we-muted">{visible.length} items · {saved.length} saved changes</p>
     <ul>{visible.slice(0,200).map((x,i)=>{const change=saved.find(s=>s.selector===x.selector&&s.kind===x.kind&&s.node_index===x.node_index);const on=active&&active.selector===x.selector&&active.kind===x.kind&&active.node_index===x.node_index;return <li key={i}><button type="button" className={on?'on':''} onClick={()=>pick(x)}><b className={'we-kind we-'+x.kind}>{kindLabel[x.kind].split(' ')[0]}</b><span>{label(x)||'(empty)'}</span>{change&&<i>{change.state}</i>}</button></li>})}</ul>
     {!demo&&<ExportRecords basename="landshop-content-revisions" rows={saved.map(x=>({route:x.route,selector:x.selector,kind:x.kind,original:x.original,replacement:x.replacement,state:x.state,version:x.version}))}/>}
    </div>}
   </aside>
   <section className="we-canvas" aria-label="Page preview">
    {preview?<div className="we-frame" style={{width:device}}><iframe ref={frame} title="Website page, click to edit" sandbox="allow-same-origin" srcDoc={preview} onLoad={attach}/></div>:<p className="we-muted we-empty">{busy?'Loading the page…':'Choose a page to start.'}</p>}
   </section>
   <aside className="we-right" aria-label="Edit selected item">
    {active&&<form onSubmit={e=>{e.preventDefault();void save('draft')}}>
     <div className="we-right-head"><div><small>Editing</small><h2>{kindLabel[active.kind]}</h2></div><button type="button" className="we-icon-btn" aria-label="Close panel" onClick={()=>{if(active.replacement!==baseline.current)void saveRow(active,'draft',true);setActive(null)}}>×</button></div>
     {related.length>1&&<div className="we-chips">{related.map((r,i)=><button type="button" key={i} className={r.kind===active.kind&&r.node_index===active.node_index?'on':''} onClick={()=>pick(r)}>{kindLabel[r.kind]}</button>)}</div>}
     {parent&&<button type="button" className="we-link" onClick={()=>pick(parent)}>↑ Select the section around it</button>}
     {active.kind==='text'&&<label className="we-field"><span>Text</span><textarea rows={5} required maxLength={10000} autoFocus key={active.selector+active.node_index} value={active.replacement} onChange={e=>setActive({...active,replacement:e.target.value})}/></label>}
     {active.kind==='link'&&<label className="we-field"><span>Link destination</span><input required value={active.replacement} onChange={e=>setActive({...active,replacement:e.target.value})} placeholder="/contact"/></label>}
     {['image','video'].includes(active.kind)&&<div className="we-field"><span>{active.kind==='image'?'Image':'Video'}</span>
      {active.kind==='image'&&<button type="button" className="we-thumb" onClick={()=>setMedia(true)} aria-label="Change image from the media library"><img src={(active.replacement.startsWith('/')?ORIGIN:'')+active.replacement} alt=""/><span>Change image</span></button>}
      <button type="button" className="we-btn" onClick={()=>setMedia(true)}>Choose from media library</button>
      <input aria-label="Image address" value={active.replacement} onChange={e=>setActive({...active,replacement:e.target.value})}/></div>}
     {style&&<>
      <div className="we-devices we-bp" role="group" aria-label="Applies to">{[['base','All screens'],['tablet','Tablet'],['mobile','Mobile'],['hover','On hover'],['active','On click']].map(([b,n])=><button type="button" key={b} className={breakpoint===b?'on':''} onClick={()=>setBreakpoint(b)}>{n}</button>)}</div>
      {breakpoint==='hover'&&<p className="we-muted">These values apply while the mouse is over this element. Add a transition on “All screens” to make it smooth.</p>}{breakpoint==='active'&&<p className="we-muted">These values apply while the element is clicked or tapped, and when it is reached with the keyboard.</p>}
      {groups.map(([g,props])=><details key={g} open={g==='Colours'||(breakpoint==='hover'||breakpoint==='active'?g==='Effects':g==='Spacing')||props.some(p=>Boolean(val(p)))} className="we-group"><summary>{g}</summary>
       {props.map(k=><label key={k} className="we-prop"><span>{k.replace(/-/g,' ')}</span>
        {k.includes('color')?<span className="we-colour"><input type="color" value={/^#[0-9a-f]{6}$/i.test(val(k))?val(k):'#ffffff'} onChange={e=>setProp(k,e.target.value)} aria-label={k}/><input value={val(k)} onChange={e=>setProp(k,e.target.value)} placeholder="Default"/></span>
        :choices[k]?<select value={val(k)} onChange={e=>setProp(k,e.target.value)}><option value="">Default</option>{choices[k].map(c=><option key={c}>{c}</option>)}</select>
        :presets[k]?<span className="we-preset"><select aria-label={k+' preset'} value={presets[k].some(([,v])=>v===val(k))?val(k):''} onChange={e=>setProp(k,e.target.value)}><option value="">{val(k)?'Custom value':'Default'}</option>{presets[k].map(([n,v])=><option key={v} value={v}>{n}</option>)}</select>{k!=='animation-timeline'&&<input value={val(k)} onChange={e=>setProp(k,e.target.value)} placeholder="Or type a value"/>}</span>
        :<input value={val(k)} onChange={e=>setProp(k,e.target.value)} placeholder={k==='font-size'?'16px':k==='padding'||k==='margin'?'24px 0':k==='grid-template-columns'?'1fr 1fr':k==='letter-spacing'?'0.5px':''}/>}
        {help[k]&&<small className="we-muted">{help[k]}</small>}
        {k.includes('color')&&<span className="we-swatches">{swatches.map(c=><button type="button" key={c} style={{background:c}} aria-label={'Use '+c} onClick={()=>setProp(k,c)}/>)}</span>}
       </label>)}
      </details>)}
      <details className="we-group" open={Boolean(val('background-image'))}><summary>Background image</summary>
       {val('background-image')&&<div className="we-thumb"><img src={(()=>{const u=val('background-image').slice(4,-1);return u.startsWith('/')?ORIGIN+u:u})()} alt=""/></div>}
       <div className="we-actions"><button type="button" className="we-btn" onClick={()=>{setBgPick(true);setMedia(true)}}>{val('background-image')?'Change background':'Choose background'}</button>{val('background-image')&&<button type="button" className="we-link" onClick={()=>setProp('background-image','')}>Remove</button>}</div>
       <p className="we-muted">Pick from the media library. It applies to the screen size chosen above.</p></details>
     </>}
     <label className="we-field"><span>Note for the history (optional)</span><input maxLength={1000} value={active.reason||''} onChange={e=>setActive({...active,reason:e.target.value})} placeholder="e.g. Update the About page heading"/></label>
     <div className="we-actions"><button className="we-btn we-btn-ghost" disabled={busy} title="Ctrl+S">Save draft</button><button type="button" className="we-btn" disabled={busy} onClick={()=>void save('published')} title="Ctrl+Enter">Publish</button>{active.version>0&&<button type="button" className="we-link" disabled={busy} onClick={()=>void save('archived')}>Restore original</button>}</div>
     <p className="we-muted">Revision {active.version}. Every published change is versioned.{dirtyActive?' Unsaved: picking something else keeps this as a draft.':''} Ctrl+S saves a draft, Ctrl+Enter publishes.</p>
    </form>}
   </aside>
  </div>
  {media&&<MediaLibrary demo={demo} origin={ORIGIN} pickable={bgPick||active?.kind==='image'} onClose={()=>{setMedia(false);setBgPick(false)}} onPick={url=>{if(bgPick)setProp('background-image','url('+url+')');else if(active?.kind==='image')setActive({...active,replacement:url});setMedia(false);setBgPick(false)}}/>}
 </div>;
}
