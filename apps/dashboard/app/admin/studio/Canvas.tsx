'use client';
/**
 * Centre panel: the real block renderer inside an iframe (so screen-size media queries behave
 * exactly as on the website), with selection, hover, drag-to-move, drop from the library,
 * resize handles, section padding handles, alignment snapping and inline text editing.
 */
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import StudioRenderer,{type CmsData} from '../../../../../packages/shared/studio/Renderer';
import {findNode,findParent,isDescendant,canContain,blockMap,type StudioNode} from '../../../../../packages/shared/studio/schema';
import I from './StudioIcon';
import {compileStyleMap,animationPresets,breakpoints,type StyleState,type Tokens,type StyleMap} from '../../../../../packages/shared/studio/styles';

export type Drop={parentId:string|null;index:number};
type Box={top:number;left:number;width:number;height:number};
type Props={tree:StudioNode[];tokens:Tokens;origin:string;siteCSS:string[];width:number;zoom:number;selected:string|null;cms:CmsData;globals:Record<string,StudioNode[]>;
 forceState:StyleState;docKind:string;onSelect:(id:string|null)=>void;onMove:(id:string,drop:Drop)=>void;onInsert:(type:string,drop:Drop)=>void;
 onText:(id:string,key:string,value:string)=>void;onStyle:(id:string,changes:Record<string,string>)=>void;onPickImage:(id:string)=>void;playSignal:number;canEdit:boolean;
 onKey:(e:KeyboardEvent)=>void};

const FRAME_HTML=(css:string[])=>'<!doctype html><html><head><meta charset="utf-8">'+css.map(h=>'<link rel="stylesheet" href="'+h.replace(/"/g,'')+'">').join('')+
 '<style>html,body{margin:0;min-height:100%;background:#fff}body{padding:0}#vs-root{min-height:100vh}[data-studio-id]{cursor:default}[data-studio-locked]{cursor:not-allowed}'+
 '[contenteditable]{outline:2px solid #f26b10!important;outline-offset:3px;cursor:text!important}.lsb-drop-empty{border:1.5px dashed #9fc5b6;border-radius:8px;padding:22px;text-align:center;color:#5e756d;font:500 13px/1.4 Inter,system-ui,sans-serif;background:rgba(237,248,244,.6)}'+
 '.vs-chrome{display:flex;align-items:center;justify-content:center;height:44px;background:#0f1f1b;color:#9bb3aa;font:500 12px Inter,system-ui,sans-serif;letter-spacing:.02em}.vs-chrome--foot{height:72px}</style></head><body><div id="vs-root"></div></body></html>';

export default function Canvas(p:Props){
 const frame=useRef<HTMLIFrameElement>(null),root=useRef<Root|null>(null),wrap=useRef<HTMLDivElement>(null);
 const [ready,setReady]=useState(false);const [hover,setHover]=useState<string|null>(null);
 const [boxes,setBoxes]=useState<{sel?:Box;hov?:Box;parent?:Box}>({});const [indicator,setIndicator]=useState<Box|null>(null);const [measure,setMeasure]=useState('');
 const props=useRef(p);props.current=p;
 const editingText=useRef(false);
 const [srcDoc]=useState(()=>FRAME_HTML(p.siteCSS));
 const doc=()=>frame.current?.contentDocument||null;
 const el=(id:string|null)=>id?doc()?.querySelector('[data-studio-id="'+id+'"]') as HTMLElement|null:null;

 // Render the tree into the iframe with its own React root, so events work inside it.
 useEffect(()=>{if(!ready)return;const d=doc();if(!d)return;if(!root.current)root.current=createRoot(d.getElementById('vs-root')!);
  if(editingText.current)return;
  const force=p.selected&&p.forceState!=='default'?forcedCSS(p.tree,p.selected,p.forceState):'';
  root.current.render(<>
   {p.docKind==='page'&&<div className="vs-chrome" aria-hidden>Website header (locked: shown on every page)</div>}
   <StudioRenderer tree={p.tree} tokens={p.tokens} editing origin={p.origin} cms={p.cms} globals={p.globals} trusted/>
   {force&&<style>{force}</style>}
   {p.docKind==='page'&&<div className="vs-chrome vs-chrome--foot" aria-hidden>Newsletter strip and website footer (locked)</div>}
  </>);
 },[ready,p.tree,p.tokens,p.origin,p.cms,p.globals,p.docKind,p.selected,p.forceState]);
 useEffect(()=>()=>{const r=root.current;root.current=null;setTimeout(()=>r?.unmount(),0)},[]);
 useEffect(()=>{const d=doc();if(!d||!p.selected)return;d.querySelectorAll('[data-vs-force]').forEach(x=>x.removeAttribute('data-vs-force'));if(p.forceState!=='default')el(p.selected)?.setAttribute('data-vs-force','')},[p.selected,p.forceState,p.tree]);

 // Keep the overlay boxes on top of the elements.
 useEffect(()=>{let raf=0;const tick=()=>{const f=frame.current,w=wrap.current;if(f&&w){const fr=f.getBoundingClientRect(),wr=w.getBoundingClientRect();const z=props.current.zoom;
   const conv=(e:HTMLElement|null):Box|undefined=>{if(!e)return undefined;const r=e.getBoundingClientRect();return {top:fr.top-wr.top+r.top*z+w.scrollTop,left:fr.left-wr.left+r.left*z+w.scrollLeft,width:r.width*z,height:r.height*z}};
   const sel=el(props.current.selected);const par=props.current.selected?el(findParent(props.current.tree,props.current.selected)?.parent?.id||null):null;
   const next={sel:conv(sel),hov:hover!==props.current.selected?conv(el(hover)):undefined,parent:conv(par)};
   setBoxes(b=>JSON.stringify(b)===JSON.stringify(next)?b:next)}raf=requestAnimationFrame(tick)};raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf)},[hover]);

 /** Where a drop at (x,y) in iframe coordinates would land. */
 const dropAt=useCallback((x:number,y:number,dragging:{id?:string;type?:string}):{drop:Drop;line:Box}|null=>{
  const d=doc();if(!d)return null;const tree=props.current.tree;
  let t=d.elementFromPoint(x,y) as HTMLElement|null;
  const empty=t?.closest('[data-studio-empty]') as HTMLElement|null;
  if(empty){const pid=empty.dataset.studioEmpty!;const parent=findNode(tree,pid);const probe=dragging.id?findNode(tree,dragging.id):{type:dragging.type!} as StudioNode;
   if(parent&&probe&&canContain(parent,probe)&&!(dragging.id&&(pid===dragging.id||isDescendant(tree,dragging.id,pid)))){const r=empty.getBoundingClientRect();return {drop:{parentId:pid,index:0},line:{top:r.top,left:r.left,width:r.width,height:r.height}}}}
  t=t?.closest('[data-studio-id]') as HTMLElement|null;
  if(!t){// Below everything: append at top level.
   const probe=dragging.id?findNode(tree,dragging.id):{type:dragging.type?.startsWith('preset:')?'section':dragging.type} as StudioNode;if(probe&&!canContain(null,probe))return null;
   const last=d.querySelector('.lsb-root')?.lastElementChild as HTMLElement|null;const r=last?.getBoundingClientRect();return {drop:{parentId:null,index:tree.length},line:{top:(r?.bottom??20)-2,left:r?.left??0,width:r?.width??600,height:4}}}
  const probe:StudioNode|null=dragging.id?findNode(tree,dragging.id):{id:'probe',type:dragging.type!.startsWith('preset:')?'section':dragging.type!,props:{}};if(!probe)return null;
  let id=t.dataset.studioId!;
  // Never drop into itself.
  while(dragging.id&&(id===dragging.id||isDescendant(tree,dragging.id,id))){const up=findParent(tree,id)?.parent;if(!up)return null;id=up.id;t=el(id)!}
  const node=findNode(tree,id)!;const r=t.getBoundingClientRect();
  const parentEl=t.parentElement;const cs=parentEl?d.defaultView!.getComputedStyle(parentEl):null;
  const horizontal=!!cs&&((cs.display.includes('flex')&&cs.flexDirection.startsWith('row'))||(cs.display.includes('grid')&&cs.gridTemplateColumns.split(' ').length>1));
  const rel=horizontal?(x-r.left)/r.width:(y-r.top)/r.height;
  const def=blockMap[node.type];
  if(def?.container&&rel>0.25&&rel<0.75&&canContain(node,probe)){const kids=node.children||[];
   // Inside: pick the nearest child position.
   let index=kids.length;let line:Box={top:r.bottom-6,left:r.left+6,width:r.width-12,height:3};
   for(let i=0;i<kids.length;i++){const ke=el(kids[i].id);if(!ke)continue;const kr=ke.getBoundingClientRect();if(y<kr.top+kr.height/2){index=i;line={top:kr.top-2,left:kr.left,width:kr.width,height:3};break}}
   return {drop:{parentId:node.id,index},line}}
  const loc=findParent(tree,id)!;const before=rel<0.5;
  if(!canContain(loc.parent,probe)){// e.g. a block dropped next to a column goes inside that column.
   if(node.type==='column'){return {drop:{parentId:node.id,index:before?0:(node.children||[]).length},line:{top:before?r.top:r.bottom-3,left:r.left,width:r.width,height:3}}}return null}
  const line=horizontal?{top:r.top,left:before?r.left-2:r.right-1,width:3,height:r.height}:{top:before?r.top-2:r.bottom-1,left:r.left,width:r.width,height:3};
  return {drop:{parentId:loc.parent?.id??null,index:loc.index+(before?0:1)},line};
 },[]);
 const toWrap=(b:Box):Box=>{const f=frame.current!,w=wrap.current!;const fr=f.getBoundingClientRect(),wr=w.getBoundingClientRect();const z=props.current.zoom;return {top:fr.top-wr.top+b.top*z+w.scrollTop,left:fr.left-wr.left+b.left*z+w.scrollLeft,width:Math.max(3,b.width*z),height:Math.max(3,b.height*z)}};

 // Wire events inside the iframe document.
 const onLoad=()=>{const d=doc();if(!d)return;setReady(true);
  d.addEventListener('mousemove',e=>{if(editingText.current)return;const t=(e.target as Element).closest?.('[data-studio-id]') as HTMLElement|null;setHover(t?.dataset.studioId||null)});
  d.addEventListener('mouseleave',()=>setHover(null));
  d.addEventListener('click',e=>{const t=e.target as HTMLElement;if(t.closest('[contenteditable]'))return;
   // Links, buttons and forms never navigate inside the editor; tabs and accordions still work.
   const interactive=t.closest('.lsb-acc button,.lsb-tablist button,.lsb-car-nav button,.lsb-dots button');
   if(!interactive){e.preventDefault()}e.stopPropagation();
   const n=t.closest('[data-studio-id]') as HTMLElement|null;props.current.onSelect(n?.dataset.studioId||null)},true);
  d.addEventListener('submit',e=>e.preventDefault(),true);
  d.addEventListener('dblclick',e=>{if(!props.current.canEdit)return;const t=e.target as HTMLElement;const n=t.closest('[data-studio-id]') as HTMLElement|null;if(!n||n.dataset.studioLocked)return;const id=n.dataset.studioId!;
   const textEl=t.closest('[data-studio-text]') as HTMLElement|null;
   if(textEl&&textEl.closest('[data-studio-id]')===n){e.preventDefault();startTextEdit(textEl,id);return}
   if(t.tagName==='IMG'||n.classList.contains('lsb-image')){e.preventDefault();props.current.onPickImage(id)}});
  d.addEventListener('keydown',e=>{if(!editingText.current)props.current.onKey(e)});
  d.addEventListener('dragover',e=>{if(!e.dataTransfer?.types.includes('application/x-landshop-block'))return;e.preventDefault();e.dataTransfer.dropEffect='copy';const type=(window as unknown as {__vsDragType?:string}).__vsDragType||'paragraph';const r=dropAt(e.clientX,e.clientY,{type});setIndicator(r?toWrap(r.line):null)});
  d.addEventListener('dragleave',e=>{if(!(e.relatedTarget))setIndicator(null)});
  d.addEventListener('drop',e=>{const type=e.dataTransfer?.getData('application/x-landshop-block');setIndicator(null);if(!type||!(blockMap[type]||/^preset:\d+$/.test(type)))return;e.preventDefault();const r=dropAt(e.clientX,e.clientY,{type});if(r)props.current.onInsert(type,r.drop)});
 };
 function startTextEdit(textEl:HTMLElement,id:string){
  editingText.current=true;const before=textEl.innerText;textEl.setAttribute('contenteditable','plaintext-only');if(textEl.contentEditable!=='plaintext-only')textEl.setAttribute('contenteditable','true');
  textEl.focus();const sel=doc()!.getSelection();const range=doc()!.createRange();range.selectNodeContents(textEl);sel?.removeAllRanges();sel?.addRange(range);
  const finish=(save:boolean)=>{textEl.removeAttribute('contenteditable');textEl.removeEventListener('blur',blur);textEl.removeEventListener('keydown',key);editingText.current=false;
   const v=textEl.innerText.replace(/\u00a0/g,' ');if(save&&v!==before)props.current.onText(id,textEl.dataset.studioText||'text',v);else textEl.innerText=before};
  const blur=()=>finish(true);
  const key=(e:KeyboardEvent)=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();finish(false)}if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();textEl.blur()}};
  textEl.addEventListener('blur',blur);textEl.addEventListener('keydown',key);
 }

 // Drag the selected block to a new place.
 const startMove=(e:React.PointerEvent)=>{if(!p.selected||!p.canEdit)return;const id=p.selected;const node=findNode(p.tree,id);if(!node||node.locked)return;e.preventDefault();
  let last:Drop|null=null;const fr=()=>frame.current!.getBoundingClientRect();
  const move=(ev:PointerEvent)=>{const r=fr();const z=props.current.zoom;const res=dropAt((ev.clientX-r.left)/z,(ev.clientY-r.top)/z,{id});last=res?.drop||null;setIndicator(res?toWrap(res.line):null)};
  const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);setIndicator(null);if(last)props.current.onMove(id,last)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);
 };
 // Resize width/height, or a section's top/bottom padding.
 const startResize=(e:React.PointerEvent,mode:'w'|'h'|'wh'|'pt'|'pb')=>{if(!p.selected||!p.canEdit)return;const id=p.selected;const target=el(id);if(!target)return;const node=findNode(p.tree,id);if(node?.locked)return;e.preventDefault();e.stopPropagation();
  const z=p.zoom;const sx=e.clientX,sy=e.clientY;const r=target.getBoundingClientRect();const parentW=target.parentElement?.getBoundingClientRect().width||r.width;
  const cs=doc()!.defaultView!.getComputedStyle(target);const pt=parseFloat(cs.paddingTop)||0,pb=parseFloat(cs.paddingBottom)||0;let changes:Record<string,string>={};
  const move=(ev:PointerEvent)=>{const dx=(ev.clientX-sx)/z,dy=(ev.clientY-sy)/z;changes={};const snap=(v:number)=>ev.shiftKey?Math.round(v/10)*10:Math.round(v);
   if(mode==='w'||mode==='wh'){let w=Math.max(20,r.width+dx);let label='';const fr=[0.25,1/3,0.5,2/3,0.75,1].find(f=>Math.abs(w-parentW*f)<8);
    if(fr){changes.width=Math.round(fr*1000)/10+'%';label=changes.width}else{w=snap(w);changes.width=w+'px';label=w+'px'}target.style.width=changes.width;setMeasure(label+(mode==='wh'?'':''))}
   if(mode==='h'||mode==='wh'){const h=Math.max(10,snap(r.height+dy));const prop=node&&blockMap[node.type]?.container?'min-height':'height';changes[prop]=h+'px';target.style.setProperty(prop,h+'px');setMeasure(m=>(mode==='wh'?m.split(' × ')[0]+' × ':'')+h+'px')}
   if(mode==='pt'){const v=Math.max(0,snap(pt+dy));changes['padding-top']=v+'px';target.style.paddingTop=v+'px';setMeasure('Top padding '+v+'px')}
   if(mode==='pb'){const v=Math.max(0,snap(pb+dy));changes['padding-bottom']=v+'px';target.style.paddingBottom=v+'px';setMeasure('Bottom padding '+v+'px')}};
  const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);setMeasure('');target.removeAttribute('style');if(Object.keys(changes).length)props.current.onStyle(id,changes)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);
 };

 // Animation preview for the selected block.
 useEffect(()=>{if(!p.playSignal||!p.selected)return;const target=el(p.selected);const node=findNode(p.tree,p.selected);const a=node?.animation;if(!target||!a)return;
  const d=doc()!;const st=d.createElement('style');st.textContent='@keyframes '+a.preset+'{'+animationPresets[a.preset].keyframes+'}.lsb-root [data-vs-play]{animation:'+a.preset+' '+a.duration+'ms '+a.easing+' '+a.delay+'ms '+(a.iterations==='infinite'?'3':a.iterations)+' '+a.direction+' both!important;opacity:1}';d.head.appendChild(st);
  target.setAttribute('data-vs-play','');const total=(a.duration*(a.iterations==='infinite'?3:Number(a.iterations)||1))+a.delay+100;
  const t=setTimeout(()=>{target.removeAttribute('data-vs-play');st.remove()},total);return()=>{clearTimeout(t);target.removeAttribute('data-vs-play');st.remove()}},[p.playSignal]);

 useLayoutEffect(()=>{setIndicator(null)},[p.tree]);
 const selNode=p.selected?findNode(p.tree,p.selected):null;const isSection=selNode&&['section','container','column'].includes(selNode.type);
 const height=Math.max(600,(wrap.current?.clientHeight||800)/p.zoom-40);
 return <div className="vs-canvas-wrap" ref={wrap} onMouseLeave={()=>setHover(null)}>
  <div className="vs-frame-holder" style={{width:p.width*p.zoom,height:height*p.zoom}}>
   <iframe ref={frame} title="Page canvas: click to select, double-click text to edit" srcDoc={srcDoc} onLoad={onLoad} style={{width:p.width,height,transform:'scale('+p.zoom+')',transformOrigin:'0 0'}}/>
  </div>
  {boxes.hov&&<div className="vs-box vs-box--hover" style={boxes.hov}/>}
  {boxes.parent&&<div className="vs-box vs-box--parent" style={boxes.parent}/>}
  {boxes.sel&&selNode&&<div className={'vs-box vs-box--sel'+(selNode.locked?' locked':'')} style={boxes.sel}>
   <div className="vs-box-tag" style={boxes.sel.top<30?{top:'100%',marginTop:4}:undefined}>
    {p.canEdit&&!selNode.locked&&<button type="button" className="vs-drag" title="Drag to move" aria-label="Drag to move" onPointerDown={startMove}><I n="grip" s={13}/></button>}
    <span>{selNode.name||blockMap[selNode.type]?.label}</span>{selNode.locked&&<em>locked</em>}
   </div>
   {p.canEdit&&!selNode.locked&&<>
    <span className="vs-handle vs-handle--e" onPointerDown={e=>startResize(e,'w')} title="Drag to change width (snaps to 25/33/50/66/75/100%; Shift = steps of 10)"/>
    <span className="vs-handle vs-handle--s" onPointerDown={e=>startResize(e,'h')} title="Drag to change height"/>
    <span className="vs-handle vs-handle--se" onPointerDown={e=>startResize(e,'wh')} title="Drag to change width and height"/>
    {isSection&&<><span className="vs-pad vs-pad--t" onPointerDown={e=>startResize(e,'pt')} title="Drag to change top padding"/><span className="vs-pad vs-pad--b" onPointerDown={e=>startResize(e,'pb')} title="Drag to change bottom padding"/></>}
   </>}
  </div>}
  {indicator&&<div className="vs-indicator" style={indicator}/>}
  {measure&&boxes.sel&&<div className="vs-measure" style={{top:boxes.sel.top+boxes.sel.height+8,left:boxes.sel.left+boxes.sel.width/2}}>{measure}</div>}
 </div>;
}

/** Shows the chosen state's styles without hovering (so hover/focus/active/disabled can be designed). */
function forcedCSS(tree:StudioNode[],id:string,state:StyleState){
 const n=findNode(tree,id);if(!n?.style)return '';const m:StyleMap={};
 for(const bp of breakpoints){const props=n.style[bp]?.[state];if(props)m[bp]={default:props}}
 return compileStyleMap('.lsb-root .lsb-'+id+'[data-vs-force]',m);
}
