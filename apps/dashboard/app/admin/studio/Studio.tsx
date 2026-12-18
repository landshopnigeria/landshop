'use client';
/**
 * Landshop Visual Studio: the three-panel editor.
 * Build mode edits block documents (pages, sections placed on coded pages, global components, templates)
 * that the website renders with fixed components. Restyle mode keeps the overlay editor for coded pages.
 * Content mode edits the lists that blocks read from.
 */
import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {blocks,blockMap,createNode,findNode,findParent,mapTree,removeNode,insertNode,canContain,moveNode,reId,duplicateNode,groupNode,ungroupNode,cleanTree,cleanSeo,studioRoute,
 type StudioNode,type StudioDocKind,type Placement,type SeoFields} from '../../../../../packages/shared/studio/schema';
import {breakpoints,breakpointLabels,previewWidths,cleanTokens,defaultTokens,cleanStyleMap,type Breakpoint,type StyleState,type Tokens,type StyleMap} from '../../../../../packages/shared/studio/styles';
import type {CmsData} from '../../../../../packages/shared/studio/Renderer';
import type {StudioBackend,DocSummary,StudioDocument,Version,Rights} from './backend';
import Canvas,{type Drop} from './Canvas';
import Layers from './Layers';
import Inspector from './Inspector';
import MediaManager from './MediaManager';
import TokensEditor from './TokensEditor';
import ContentManager from './ContentManager';
import {builtInTemplates,sectionPresets} from './templates';
import I from './StudioIcon';
import CommandPalette,{ShortcutsDialog,type Command} from './CommandPalette';
import {findInTree,replaceInTree,siblingsOf,writeBackup,readBackup,clearBackup,backupWorthOffering,tablesMissing,type Backup,type FindOptions} from './editing';
import './studio.css';

export const SITE_ORIGIN='https://www.landshopnigeria.com';
type Mode='build'|'restyle'|'content';
type LeftTab='pages'|'add'|'layers'|'media'|'design';
type SaveState='saved'|'saving'|'dirty'|'publishing'|'published'|'error'|'conflict';
type Meta={title:string;route:string|null;seo:SeoFields;placement:Placement|null};
type Snap={tree:StudioNode[];label:string;at:number};
const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
const asTree=(d:unknown)=>cleanTree(Array.isArray(d)?d:[]);
const fmt=(iso:string)=>{try{return new Date(iso).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}catch{return iso}};
const kindLabel:Record<StudioDocKind,string>={page:'Pages',section:'Sections on coded pages',global:'Global components',template:'Saved templates',tokens:'Design system'};
const codedPages=['/','/about','/projects','/properties','/social-housing','/insights','/company/vision-and-mission','/company/our-team','/company/career','/faq'];

export default function Studio({backend,restyle,initialMode='build'}:{backend:StudioBackend;restyle?:ReactNode;initialMode?:Mode}){
 const [mode,setMode]=useState<Mode>(initialMode);
 const [rights,setRights]=useState<Rights>({edit:false,publish:false,email:''});
 const [docs,setDocs]=useState<DocSummary[]>([]);
 const [doc,setDoc]=useState<StudioDocument|null>(null);
 const [tree,setTree]=useState<StudioNode[]>([]);
 const [meta,setMeta]=useState<Meta>({title:'',route:null,seo:{},placement:null});
 const rev=useRef(0);
 const [save,setSave]=useState<SaveState>('saved');const [error,setError]=useState('');
 const past=useRef<Snap[]>([]);const future=useRef<Snap[]>([]);const [, bump]=useState(0);
 const [selected,setSelected]=useState<string|null>(null);
 const [bp,setBp]=useState<Breakpoint>('desktop');const [styleState,setStyleState]=useState<StyleState>('default');
 const [width,setWidth]=useState(previewWidths.desktop);const [zoom,setZoom]=useState(0);
 const [left,setLeft]=useState<LeftTab>('pages');const [leftOpen,setLeftOpen]=useState(true);const [rightOpen,setRightOpen]=useState(true);
 const [preview,setPreview]=useState(false);
 const [phone,setPhone]=useState(false);const [pane,setPane]=useState<'canvas'|'left'|'right'>('canvas');
 useEffect(()=>{const mq=window.matchMedia('(max-width: 760px)');const on=()=>{setPhone(mq.matches);if(mq.matches){setBp('mobile');setWidth(previewWidths.mobile)}};on();mq.addEventListener('change',on);return()=>mq.removeEventListener('change',on)},[]);
 const stageRef=useRef<HTMLElement>(null);const [stageW,setStageW]=useState(1200);
 useEffect(()=>{const el=stageRef.current;if(!el)return;const ro=new ResizeObserver(([e])=>setStageW(e.contentRect.width));ro.observe(el);return()=>ro.disconnect()},[mode,preview,leftOpen,rightOpen]);
 const scale=zoom?zoom/100:Math.min(1,Math.max(0.2,(stageW-40)/width));
 const [tokensDoc,setTokensDoc]=useState<StudioDocument|null>(null);const [tokens,setTokens]=useState<Tokens>(defaultTokens);const tokensRev=useRef(0);const [tokensDirty,setTokensDirty]=useState(false);
 const [globals,setGlobals]=useState<Record<string,StudioNode[]>>({});
 const [cms,setCms]=useState<CmsData>({});
 const [siteCSS,setSiteCSS]=useState<string[]>([]);
 const [playSignal,setPlaySignal]=useState(0);
 const [dialog,setDialog]=useState<null|'publish'|'history'|'newPage'|'newSection'|'saveVersion'|'saveTemplate'>(null);
 const [picker,setPicker]=useState<null|{kind:'image'|'video';cb:(url:string,alt?:string)=>void}>(null);
 const [toast,setToast]=useState('');
 const [overlay,setOverlay]=useState<null|'palette'|'keys'|'find'>(null);
 const [backup,setBackup]=useState<Backup|null>(null);
 const [missing,setMissing]=useState(false);
 const canEdit=rights.edit&&!preview&&!!doc&&doc.status!=='archived';
 const dirty=save==='dirty'||save==='error';

 const flash=useCallback((m:string)=>{setToast(m);window.setTimeout(()=>setToast(t=>t===m?'':t),3200)},[]);
 const fail=useCallback((e:unknown)=>{const m=e instanceof Error?e.message:'Something went wrong.';setError(m);flash(m)},[flash]);

 /* ---------- loading ---------- */
 const refreshDocs=useCallback(async()=>{const list=await backend.list();setDocs(list);return list},[backend]);
 const loadGlobals=useCallback(async(list:DocSummary[])=>{const out:Record<string,StudioNode[]>={};
  await Promise.all(list.filter(d=>d.kind==='global').map(async d=>{try{out[d.id]=asTree((await backend.get(d.id)).draft)}catch{}}));setGlobals(out)},[backend]);
 useEffect(()=>{let gone=false;(async()=>{
  try{const [r,list]=await Promise.all([backend.rights(),refreshDocs()]);if(gone)return;setRights(r);
   const tk=list.find(d=>d.kind==='tokens');
   if(tk){const full=await backend.get(tk.id);setTokensDoc(full);setTokens(cleanTokens(full.draft));tokensRev.current=full.draft_rev}
   void loadGlobals(list);
   const first=list.find(d=>d.kind==='page')||list.find(d=>d.kind==='section');if(first)await open(first.id);
  }catch(e){if(tablesMissing(e)){if(!gone){setMissing(true);if(initialMode==='build')setMode('restyle')}}else fail(e)}
  try{const [faqs,tests]=await Promise.all([backend.collections.list('faqs'),backend.collections.list('testimonials')]);
   if(!gone)setCms({faqs:faqs.map(f=>({title:f.title,body:String(f.data.body||'')})),testimonials:tests.map(t=>({name:t.title,quote:String(t.data.quote||''),location:String(t.data.location||''),image:t.data.image?String(t.data.image):undefined}))})}catch{}
  try{const html=await backend.snapshotHTML('/');const d=new DOMParser().parseFromString(html,'text/html');
   const links=Array.from(d.querySelectorAll('link[rel="stylesheet"]')).map(l=>l.getAttribute('href')||'').filter(Boolean).map(h=>new URL(h,SITE_ORIGIN).href).filter(h=>h.startsWith(SITE_ORIGIN+'/'));
   if(!gone)setSiteCSS(links)}catch{}
 })();return()=>{gone=true}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[backend]);

 async function open(id:string){
  if(dirty&&doc){await flush()}
  try{const d=await backend.get(id);setDoc(d);setTree(d.kind==='tokens'?[]:asTree(d.draft));rev.current=d.draft_rev;
   const m={title:d.title,route:d.route,seo:cleanSeo(d.seo),placement:d.placement};
   setMeta(m);past.current=[];future.current=[];setSelected(null);setSave('saved');setError('');bump(x=>x+1);
   const b=d.kind==='tokens'?null:readBackup(d.id);setBackup(backupWorthOffering(b,d.draft_rev,asTree(d.draft),m)?b:null);if(b&&!backupWorthOffering(b,d.draft_rev,asTree(d.draft),m))clearBackup(d.id)}catch(e){fail(e)}
 }

 /* ---------- history ---------- */
 const commit=useCallback((next:StudioNode[],label:string)=>{
  setTree(prev=>{const last=past.current[past.current.length-1];const now=Date.now();
   if(!(last&&last.label===label&&now-last.at<900&&/^(Style|Text|Content)/.test(label)))past.current.push({tree:prev,label,at:now});else last.at=now;
   if(past.current.length>200)past.current.shift();future.current=[];return next});
  setSave('dirty');bump(x=>x+1)},[]);
 const undo=useCallback(()=>{const s=past.current.pop();if(!s)return;setTree(prev=>{future.current.push({tree:prev,label:s.label,at:Date.now()});return s.tree});setSave('dirty');bump(x=>x+1);flash('Undone: '+s.label)},[flash]);
 const redo=useCallback(()=>{const s=future.current.pop();if(!s)return;setTree(prev=>{past.current.push({tree:prev,label:s.label,at:Date.now()});return s.tree});setSave('dirty');bump(x=>x+1);flash('Redone: '+s.label)},[flash]);
 const setMetaDirty=(m:Partial<Meta>)=>{setMeta(x=>({...x,...m}));setSave('dirty')};

 /* ---------- autosave ---------- */
 const latest=useRef({tree,meta,doc});latest.current={tree,meta,doc};
 const saving=useRef<Promise<void>|null>(null);
 const flush=useCallback(async()=>{const {tree:t,meta:m,doc:d}=latest.current;if(!d)return;
  if(saving.current){await saving.current}
  const run=(async()=>{setSave('saving');
   try{const r=await backend.saveDraft(d.id,rev.current,t,{title:m.title,seo:m.seo,placement:d.kind==='section'?m.placement:undefined,route:d.kind==='page'?m.route:undefined});
    rev.current=r.draft_rev;setSave(s=>s==='saving'?'saved':s);setError('');
    setDocs(list=>list.map(x=>x.id===d.id?{...x,title:m.title,route:m.route,placement:m.placement,updated_at:r.updated_at,draft_rev:r.draft_rev}:x));
    if(d.kind==='global')setGlobals(g=>({...g,[d.id]:t}))}
   catch(e){const msg=e instanceof Error?e.message:'Could not save.';setError(msg);setSave(/another window|revision/i.test(msg)?'conflict':'error')}})();
  saving.current=run;await run;saving.current=null},[backend]);
 useEffect(()=>{if(save!=='dirty'||!rights.edit)return;const t=window.setTimeout(()=>{void flush()},1000);return()=>window.clearTimeout(t)},[save,tree,meta,flush,rights.edit]);
 /* every unsaved change is also kept on this computer until the server has it */
 useEffect(()=>{if(!doc||doc.kind==='tokens')return;if(save==='dirty'||save==='error'||save==='conflict')writeBackup(doc.id,{rev:rev.current,at:Date.now(),tree,meta});else if((save==='saved'||save==='published')&&!backup)clearBackup(doc.id)},[save,tree,meta,doc,backup]);
 useEffect(()=>{if(!tokensDirty||!tokensDoc)return;const t=window.setTimeout(async()=>{try{const r=await backend.saveDraft(tokensDoc.id,tokensRev.current,tokens);tokensRev.current=r.draft_rev;setTokensDirty(false)}catch(e){fail(e)}},1500);return()=>window.clearTimeout(t)},[tokens,tokensDirty,tokensDoc,backend,fail]);
 useEffect(()=>{const h=(e:BeforeUnloadEvent)=>{if(save==='dirty'||save==='saving'||save==='error'||tokensDirty){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h)},[save,tokensDirty]);

 /* ---------- tree operations ---------- */
 const sel=selected?findNode(tree,selected):null;
 const update=(n:StudioNode,label='Content')=>commit(mapTree(tree,n.id,()=>n),label);
 const placeNew=(node:StudioNode,drop?:Drop):Drop|null=>{
  if(drop)return drop;
  if(sel){const target=blockMap[sel.type]?.container&&canContain(sel,node)?{parentId:sel.id,index:(sel.children||[]).length}:null;if(target)return target;
   const fp=findParent(tree,sel.id);if(fp&&canContain(fp.parent,node))return {parentId:fp.parent?.id??null,index:fp.index+1}}
  return {parentId:null,index:tree.length}};
 function insertBlock(node:StudioNode,drop?:Drop,label='Add '+(blockMap[node.type]?.label||'block')){
  const d=placeNew(node,drop);if(!d)return;
  let n=node;if(d.parentId===null&&!['section','container','columns'].includes(n.type)&&doc?.kind!=='global'){const s=createNode('section');n={...s,children:[n]}}
  const parent=d.parentId?findNode(tree,d.parentId):null;if(!canContain(parent,n)){flash('That block cannot go there.');return}
  commit(insertNode(tree,d.parentId,d.index,n),label);setSelected(node.id);if(phone)setPane('canvas')}
 const onInsert=(type:string,drop:Drop)=>{if(!canEdit)return;if(type.startsWith('preset:')){const p=sectionPresets[Number(type.slice(7))];if(p)insertBlock(reId(p.build()),drop,'Add '+p.name);return}insertBlock(createNode(type),drop)};
 const onMove=(id:string,drop:Drop)=>{if(!canEdit)return;const n=findNode(tree,id);if(!n||n.locked)return;commit(moveNode(tree,id,drop.parentId,drop.index),'Move '+(n.name||blockMap[n.type]?.label))};
 const onText=(id:string,key:string,value:string)=>{const n=findNode(tree,id);if(!n||n.props[key]===value)return;commit(mapTree(tree,id,x=>({...x,props:{...x.props,[key]:value}})),'Text')};
 const onStyle=(id:string,changes:Record<string,string>)=>{commit(mapTree(tree,id,x=>{const s:StyleMap=clone(x.style||{});const b={...(s[bp]||{})};const st={...(b[styleState]||{})};
  for(const [k,v] of Object.entries(changes)){if(v)st[k]=v;else delete st[k]}b[styleState]=st;s[bp]=b;return {...x,style:cleanStyleMap(s)}}),'Style')};
 const del=(id:string)=>{const n=findNode(tree,id);if(!n||n.locked){flash('Unlock the layer first.');return}const fp=findParent(tree,id);commit(removeNode(tree,id),'Delete '+(n.name||blockMap[n.type]?.label));
  const sib=fp?(fp.parent?fp.parent.children:tree)?.filter(x=>x.id!==id):[];setSelected(sib&&sib.length?sib[Math.min(fp!.index,sib.length-1)].id:fp?.parent?.id??null)};
 const dup=(id:string)=>{const r=duplicateNode(tree,id);if(r.newId){commit(r.tree,'Duplicate');setSelected(r.newId)}};
 const toggleHidden=(id:string)=>commit(mapTree(tree,id,x=>{const h={...(x.hidden||{})};h[bp]=!h[bp];if(!h[bp])delete h[bp];return {...x,hidden:Object.keys(h).length?h:undefined}}),'Hide on '+breakpointLabels[bp]);
 const toggleLock=(id:string)=>commit(mapTree(tree,id,x=>({...x,locked:!x.locked||undefined})),'Lock');
 const rename=(id:string,name:string)=>commit(mapTree(tree,id,x=>({...x,name:name.trim().slice(0,60)||undefined})),'Rename');
 const group=(id:string)=>{const r=groupNode(tree,id);if(r.newId){commit(r.tree,'Group');setSelected(r.newId)}};
 const ungroup=(id:string)=>{commit(ungroupNode(tree,id),'Ungroup');setSelected(null)};

 /* clipboard (works across pages and tabs) */
 const copyNode=()=>{if(!sel)return;localStorage.setItem('vs-clip-node',JSON.stringify(sel));flash('Copied '+(sel.name||blockMap[sel.type]?.label))};
 const pasteNode=()=>{try{const raw=JSON.parse(localStorage.getItem('vs-clip-node')||'null');const [n]=cleanTree([raw]);if(n)insertBlock(reId(n),undefined,'Paste')}catch{flash('Nothing to paste.')}};
 const copyStyle=()=>{if(!sel)return;localStorage.setItem('vs-clip-style',JSON.stringify(sel.style||{}));flash('Style copied')};
 const pasteStyle=()=>{if(!sel)return;try{const s=cleanStyleMap(JSON.parse(localStorage.getItem('vs-clip-style')||'{}'));update({...sel,style:s},'Paste style');flash('Style pasted')}catch{}};

 const moveBy=(id:string,delta:number)=>{const s=siblingsOf(tree,id);if(!s)return;const n=s.list[s.index];if(n.locked){flash('Unlock the layer first.');return}
  const to=s.index+delta;if(to<0||to>=s.list.length)return;commit(moveNode(tree,id,s.parent?.id??null,delta>0?to+1:to),delta<0?'Move up':'Move down')};
 const selectSibling=(delta:number)=>{if(!sel){if(tree[0])setSelected(tree[0].id);return}const s=siblingsOf(tree,sel.id);if(!s)return;const n=s.list[s.index+delta];if(n)setSelected(n.id)};
 const restoreBackup=()=>{if(!backup||!doc)return;commit(asTree(backup.tree),'Restore unsaved changes');const m=backup.meta as Partial<Meta>|null;if(m&&typeof m==='object')setMeta(x=>({...x,...m}));setBackup(null);flash('Your unsaved changes are back. Saving now.')};
 const discardBackup=()=>{if(doc)clearBackup(doc.id);setBackup(null)};
 const togglePreview=()=>setPreview(p=>!p);

 /* ---------- keyboard ---------- */
 const onKey=useCallback((e:KeyboardEvent)=>{
  const t=e.target as HTMLElement|null;const typing=!!t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const mod=e.ctrlKey||e.metaKey;const k=e.key.toLowerCase();
  if(mod&&k==='s'){e.preventDefault();void flush();return}
  if(mod&&k==='k'){e.preventDefault();setOverlay(o=>o==='palette'?null:'palette');return}
  if(overlay){if(k==='escape')setOverlay(null);return}
  if(mode==='build'&&doc&&mod&&k==='p'){e.preventDefault();if(e.shiftKey){if(rights.publish)setDialog('publish')}else togglePreview();return}
  if(mode==='build'&&doc&&mod&&k==='f'){e.preventDefault();setOverlay('find');return}
  if(typing)return;
  if(e.key==='?'){e.preventDefault();setOverlay('keys');return}
  if(mode==='build'&&!mod&&!e.altKey&&/^[1-4]$/.test(e.key)){setDevice(breakpoints[Number(e.key)-1]);return}
  if(mod&&k==='z'&&!e.shiftKey){e.preventDefault();undo();return}
  if(mod&&(k==='y'||(k==='z'&&e.shiftKey))){e.preventDefault();redo();return}
  if(!canEdit)return;
  if(mod&&e.altKey&&k==='c'){e.preventDefault();copyStyle();return}
  if(mod&&e.altKey&&k==='v'){e.preventDefault();pasteStyle();return}
  if(mod&&k==='c'&&sel){e.preventDefault();copyNode();return}
  if(mod&&k==='v'){e.preventDefault();pasteNode();return}
  if(mod&&k==='d'&&sel){e.preventDefault();dup(sel.id);return}
  if(mod&&k==='g'&&sel){e.preventDefault();if(e.shiftKey)ungroup(sel.id);else group(sel.id);return}
  if((k==='delete'||k==='backspace')&&sel){e.preventDefault();del(sel.id);return}
  if(e.altKey&&(k==='arrowup'||k==='arrowdown')&&sel){e.preventDefault();moveBy(sel.id,k==='arrowup'?-1:1);return}
  if(!mod&&!e.altKey&&(k==='arrowup'||k==='arrowdown')&&mode==='build'){e.preventDefault();selectSibling(k==='arrowup'?-1:1);return}
  if(k==='enter'&&sel?.children?.length){e.preventDefault();setSelected(sel.children[0].id);return}
  if(k==='escape'){const fp=sel?findParent(tree,sel.id):null;setSelected(fp?.parent?.id??null)}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[sel,tree,canEdit,undo,redo,flush,bp,styleState,overlay,mode,doc,rights.publish]);
 useEffect(()=>{const h=(e:KeyboardEvent)=>onKey(e);window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)},[onKey]);

 /* ---------- viewport ---------- */
 const setDevice=(b:Breakpoint)=>{setBp(b);setWidth(previewWidths[b])};
 const onCustomWidth=(w:number)=>{const v=Math.max(320,Math.min(2560,w||0));setWidth(v);setBp(v<=640?'mobile':v<=1024?'tablet':v<=1280?'laptop':'desktop')};

 /* ---------- documents ---------- */
 async function createDoc(kind:StudioDocKind,title:string,opts:{route?:string|null;placement?:Placement|null;draft?:StudioNode[]}){
  try{const d=await backend.create(kind,title,{...opts,seo:kind==='page'?{title}:{}});const list=await refreshDocs();if(kind==='global')void loadGlobals(list);await open(d.id);setDialog(null);flash('Created “'+title+'”')}catch(e){fail(e)}}
 async function publish(reason:string,at:string|null){if(!doc)return;await flush();if(latest.current&&save==='conflict')return;setSave('publishing');
  try{const v=await backend.publish(doc.id,reason,at);setSave('published');setDialog(null);await refreshDocs();setDoc(d=>d&&{...d,status:'published'});
   flash(at&&v.publish_at>new Date().toISOString()?'Scheduled for '+fmt(v.publish_at):'Published. Live within a minute.');window.setTimeout(()=>setSave(s=>s==='published'?'saved':s),2500)}
  catch(e){setSave('error');fail(e)}}
 async function saveAsGlobal(){if(!sel||!doc)return;const name=window.prompt('Name this global component (it will update everywhere it is used):',sel.name||blockMap[sel.type]?.label||'Component');if(!name)return;
  try{const g=await backend.create('global',name.slice(0,80),{draft:[reId(sel)]});const ref:StudioNode={...createNode('container'),name:name.slice(0,60),globalRef:g.id};
   setGlobals(x=>({...x,[g.id]:asTree(g.draft)}));commit(mapTree(tree,sel.id,()=>ref),'Make global');setSelected(ref.id);await refreshDocs();flash('Saved as a global component. Edit it from Pages, Global components.')}catch(e){fail(e)}}
 async function detachGlobal(){if(!sel?.globalRef)return;const g=globals[sel.globalRef];if(!g)return;const parent=findParent(tree,sel.id);if(!parent)return;
  let t=removeNode(tree,sel.id);g.map(reId).forEach((n,i)=>{t=insertNode(t,parent.parent?.id??null,parent.index+i,n)});commit(t,'Detach global')}

 /* ---------- quick finder ---------- */
 function buildCommands():Command[]{
  const out:Command[]=[];const add=(c:Command)=>out.push(c);
  if(mode==='build'&&doc){
   if(rights.publish)add({id:'publish',group:'Actions',label:'Publish this '+(doc.kind==='page'?'page':doc.kind),icon:'cloud',keys:'Ctrl+Shift+P',run:()=>setDialog('publish')});
   add({id:'save',group:'Actions',label:'Save now',icon:'check',keys:'Ctrl+S',run:()=>void flush()});
   add({id:'preview',group:'Actions',label:preview?'Back to editing':'Preview the page',icon:'eye',keys:'Ctrl+P',run:togglePreview});
   add({id:'find',group:'Actions',label:'Find and replace text',icon:'search',keys:'Ctrl+F',run:()=>setOverlay('find')});
   add({id:'undo',group:'Actions',label:'Undo',icon:'undo',keys:'Ctrl+Z',run:undo});add({id:'redo',group:'Actions',label:'Redo',icon:'redo',keys:'Ctrl+Shift+Z',run:redo});
   add({id:'history',group:'Actions',label:'Version history and roll back',icon:'history',run:()=>setDialog('history')});
   if(rights.edit)add({id:'version',group:'Actions',label:'Save a named version',icon:'bookmark',run:()=>setDialog('saveVersion')});
   if(doc.kind==='page'&&doc.route&&doc.status==='published')add({id:'live',group:'Actions',label:'Open the live page in a new tab',hint:doc.route,icon:'external',run:()=>window.open(SITE_ORIGIN+doc.route,'_blank','noopener')});
   breakpoints.forEach((b,n)=>add({id:'bp-'+b,group:'Screen size',label:'Show '+breakpointLabels[b].toLowerCase(),hint:previewWidths[b]+'px',icon:b,keys:String(n+1),run:()=>setDevice(b)}));
   if(canEdit){sectionPresets.forEach((p,n)=>add({id:'preset-'+n,group:'Add a ready-made section',label:p.name,icon:'plus',run:()=>onInsert('preset:'+n,placeNew(createNode('section'))!)}));
    blocks.filter(b=>b.type!=='column').forEach(b=>add({id:'block-'+b.type,group:'Add a block',label:b.label,hint:b.category,icon:'plus',run:()=>onInsert(b.type,placeNew(createNode(b.type))!)}))}
   const walk=(nodes:StudioNode[],path:string)=>nodes.forEach(n=>{const l=n.name||blockMap[n.type]?.label||n.type;const text=typeof n.props?.text==='string'?n.props.text:typeof n.props?.label==='string'?n.props.label:typeof n.props?.title==='string'?n.props.title:'';
    add({id:'layer-'+n.id,group:'Layers on this page',label:l+(text?': '+text.slice(0,50):''),hint:path,icon:'layers',run:()=>{setSelected(n.id);setRightOpen(true)}});if(n.children)walk(n.children,path?path+' › '+l:l)});
   walk(tree,'');
  }
  docs.filter(d=>d.kind!=='tokens'&&d.id!==doc?.id).forEach(d=>add({id:'doc-'+d.id,group:'Open',label:d.title,hint:d.kind==='page'?d.route||'':d.kind==='section'?(d.placement?.route?'Section on '+d.placement.route:'Section'):kindLabel[d.kind],icon:'pages',run:()=>{setMode('build');void open(d.id)}}));
  if(rights.edit&&!missing){add({id:'new-page',group:'Create',label:'New page',icon:'plus',run:()=>{setMode('build');setDialog('newPage')}});add({id:'new-section',group:'Create',label:'New section on a coded page',icon:'plus',run:()=>{setMode('build');setDialog('newSection')}})}
  add({id:'mode-build',group:'Go to',label:'Build pages',icon:'grid',run:()=>setMode('build')});
  add({id:'mode-restyle',group:'Go to',label:'Restyle coded pages (text, colours, photos)',icon:'brush',run:()=>setMode('restyle')});
  add({id:'mode-content',group:'Go to',label:'Content lists (FAQs, testimonials, team, redirects)',icon:'content',run:()=>setMode('content')});
  add({id:'media',group:'Go to',label:'Media library',icon:'image',run:()=>{setMode('build');setLeft('media');setLeftOpen(true)}});
  add({id:'design',group:'Go to',label:'Design system (colours, fonts, buttons)',icon:'palette',run:()=>{setMode('build');setLeft('design');setLeftOpen(true)}});
  add({id:'keys',group:'Help',label:'Keyboard shortcuts',icon:'grid',keys:'?',run:()=>setOverlay('keys')});
  return out;
 }

 const counts=useMemo(()=>{const c:Record<string,number>={};docs.forEach(d=>{c[d.kind]=(c[d.kind]||0)+1});return c},[docs]);
 const pageLike=doc?.kind==='page'?'page':doc?.kind||'';

 /* ---------- render ---------- */
 return <div className={'vs-app'+(preview?' vs-app--preview':'')+(phone?' vs-app--phone':'')} data-mode={mode} data-pane={pane}>
  <header className="vs-top">
   <div className="vs-brand"><a href="/admin" className="vs-back" aria-label="Back to admin" title="Back to admin"><I n="chevronLeft" s={16}/></a><img src="/media/logo-transparent.png" alt="Landshop" onError={e=>{(e.currentTarget as HTMLImageElement).style.display='none'}}/><span>Visual Studio</span></div>
   <nav className="vs-modes" aria-label="Studio mode">
    {([['build','Build','grid'],['restyle','Restyle pages','brush'],['content','Content','content']] as [Mode,string,string][]).map(([m,l,ic])=><button key={m} type="button" title={l} aria-label={l} aria-pressed={mode===m} onClick={()=>{if(m!=='build'&&dirty)void flush();setMode(m)}}><I n={ic} s={15}/>{l}</button>)}
   </nav>
   <button type="button" className="vs-finder" onClick={()=>setOverlay('palette')} title="Quick finder (Ctrl+K)" aria-label="Quick finder"><I n="search" s={14}/><span>Find anything</span><kbd>Ctrl K</kbd></button>
   {mode==='build'&&doc&&<>
    <div className="vs-devices" role="group" aria-label="Screen size">
     {breakpoints.map(b=><button key={b} type="button" title={breakpointLabels[b]+' ('+previewWidths[b]+'px)'} aria-label={breakpointLabels[b]} aria-pressed={bp===b&&width===previewWidths[b]} onClick={()=>setDevice(b)}><I n={b} s={16}/></button>)}
     <label className="vs-width"><span className="vs-sr">Custom width</span><input type="number" min={320} max={2560} value={width} onChange={e=>onCustomWidth(Number(e.target.value))}/><small>px</small></label>
     <select className="vs-zoom" aria-label="Zoom" value={zoom} onChange={e=>setZoom(Number(e.target.value))}><option value={0}>Fit ({Math.round(scale*100)}%)</option><option value={50}>50%</option><option value={75}>75%</option><option value={100}>100%</option></select>
    </div>
    <div className="vs-actions">
     <button type="button" className="vs-icon-btn" onClick={undo} disabled={!past.current.length} title="Undo (Ctrl+Z)" aria-label="Undo"><I n="undo"/></button>
     <button type="button" className="vs-icon-btn" onClick={redo} disabled={!future.current.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><I n="redo"/></button>
     <SaveBadge state={save} error={error} onRetry={()=>void flush()} onReload={()=>doc&&void open(doc.id)}/>
     <button type="button" className="vs-btn-ghost" onClick={()=>setPreview(p=>!p)} aria-pressed={preview} title={preview?'Back to editing':'Preview'} aria-label={preview?'Back to editing':'Preview'}><I n="eye" s={15}/>{preview?'Back to editing':'Preview'}</button>
     <button type="button" className="vs-btn-ghost" onClick={()=>setDialog('history')} title="History" aria-label="History"><I n="history" s={15}/>History</button>
     {rights.edit&&<button type="button" className="vs-btn-ghost" onClick={()=>setDialog('saveVersion')} title="Save a named version" aria-label="Save version"><I n="bookmark" s={15}/>Save version</button>}
     {rights.publish?<button type="button" className="vs-btn vs-btn--primary" onClick={()=>setDialog('publish')} disabled={save==='conflict'}>{doc.kind==='page'||doc.kind==='section'?'Publish':'Publish changes'}</button>:<span className="vs-muted vs-small">Publishing needs publisher rights</span>}
    </div></>}
  </header>
  {!rights.edit&&mode==='build'&&docs.length>0&&<p className="vs-banner">Your account can look around but cannot change the website. Ask an owner for Visual Studio rights.</p>}

  {rights.edit&&!!rights.scope?.length&&mode==='build'&&<p className="vs-banner vs-banner--info">Your access covers: {rights.scope.map(x=>x.startsWith('/')?'pages under '+x:x).join(', ')}. Other pages open read-only and will not save.</p>}
  {missing&&<p className="vs-banner vs-banner--info">Building new pages switches on once the editor’s database update finishes installing. Until then, restyle the existing pages here: text, colours and photos publish to the live site straight away.</p>}
  {backup&&mode==='build'&&<div className="vs-banner vs-banner--warn" role="alert"><span>This computer kept changes to “{meta.title}” from {fmt(new Date(backup.at).toISOString())} that never reached the server.</span>
   <span className="vs-row-gap"><button type="button" className="vs-btn vs-small vs-btn--primary" onClick={restoreBackup}>Bring them back</button><button type="button" className="vs-btn-ghost vs-small" onClick={discardBackup}>Discard</button></span></div>}
  {mode==='restyle'&&<div className="vs-restyle">{restyle||<p className="vs-empty">The coded-page editor is not available in this preview.</p>}</div>}
  {mode==='content'&&<ContentManager backend={backend} rights={rights}/>}

  {mode==='build'&&<div className="vs-body">
   {!preview&&<aside className={'vs-left'+(leftOpen?'':' is-collapsed')} aria-label="Pages, blocks and layers">
    <div className="vs-left-tabs" role="tablist">
     {([['pages','Pages','pages'],['add','Add','plus'],['layers','Layers','layers'],['media','Media','image'],['design','Design','palette']] as [LeftTab,string,string][]).map(([t,l,ic])=>
      <button key={t} type="button" role="tab" aria-selected={left===t} title={l} onClick={()=>{setLeft(t);setLeftOpen(true);if(phone)setPane('left')}}><I n={ic} s={18}/><span>{l}</span></button>)}
     <button type="button" className="vs-collapse" aria-label={leftOpen?'Collapse panel':'Expand panel'} onClick={()=>setLeftOpen(o=>!o)}><I n={leftOpen?'chevronLeft':'chevronRight'} s={16}/></button>
    </div>
    {leftOpen&&<div className="vs-left-body">
     {left==='pages'&&<PagesPanel docs={docs} current={doc?.id||null} counts={counts} canEdit={rights.edit} onOpen={id=>void open(id)} onNewPage={()=>setDialog('newPage')} onNewSection={()=>setDialog('newSection')}
       onDuplicate={async d=>{const title=window.prompt('Name of the copy:',d.title+' (copy)');if(!title)return;let route:string|null=null;if(d.kind==='page'){route=window.prompt('Web address of the copy (for example /offers/new):',(d.route||'')+'-copy');if(!route)return}
        try{const c=await backend.duplicate(d.id,title,route);await refreshDocs();await open(c.id)}catch(e){fail(e)}}}
       onArchive={async d=>{if(!window.confirm('Archive “'+d.title+'”? It is taken off the website and hidden here. Versions are kept.'))return;try{await backend.archive(d.id,'Archived from Studio');const list=await refreshDocs();if(doc?.id===d.id){setDoc(null);setTree([]);const n=list.find(x=>x.kind==='page');if(n)void open(n.id)}}catch(e){fail(e)}}}
       onRestyle={()=>setMode('restyle')}/>}
     {left==='add'&&<AddPanel canEdit={canEdit} onAdd={t=>onInsert(t,placeNew(createNode(t))!)} onPreset={i=>onInsert('preset:'+i,placeNew(createNode('section'))!)}/>}
     {left==='layers'&&<Layers tree={tree} selected={selected} bp={bp} onSelect={setSelected} onTree={(t,l)=>commit(t,l)} onToggleHidden={toggleHidden} onToggleLock={toggleLock} onRename={rename} onDuplicate={dup} onDelete={del} onGroup={group} onUngroup={ungroup} canEdit={canEdit}/>}
     {left==='media'&&<MediaManager backend={backend} origin={SITE_ORIGIN} inline onClose={()=>setLeft('layers')} onPick={sel&&canEdit&&(sel.type==='image'||sel.type==='video')?(url,alt)=>{update({...sel,props:{...sel.props,src:url,...(alt&&sel.type==='image'&&!sel.props.alt?{alt}:{})}},'Replace '+sel.type)}:undefined} kind={sel?.type==='video'?'video':'image'}/>}
     {left==='design'&&<div className="vs-design">
      {tokensDoc?<>
       <TokensEditor tokens={tokens} onChange={t=>{setTokens(cleanTokens(t));setTokensDirty(true)}} canEdit={rights.edit}/>
       <div className="vs-design-foot"><span className="vs-muted vs-small">{tokensDirty?'Saving…':'Draft saved. Preview shows the draft.'}</span>
        {rights.publish&&<button type="button" className="vs-btn vs-btn--primary vs-small" onClick={async()=>{try{await backend.saveDraft(tokensDoc.id,tokensRev.current,tokens).then(r=>{tokensRev.current=r.draft_rev});setTokensDirty(false);await backend.publish(tokensDoc.id,'Design system update');flash('Design system published.')}catch(e){fail(e)}}}>Publish design system</button>}</div>
      </>:<div className="vs-empty"><p>The design system holds your brand colours, fonts, button styles and spacing. Studio blocks use it everywhere.</p>
       {rights.edit&&<button type="button" className="vs-btn" onClick={async()=>{try{const d=await backend.create('tokens','Design system',{draft:defaultTokens as unknown as StudioNode[]});setTokensDoc(d);setTokens(cleanTokens(d.draft));tokensRev.current=d.draft_rev;await refreshDocs()}catch(e){fail(e)}}}>Start with Landshop defaults</button>}</div>}
     </div>}
    </div>}
   </aside>}

   <main className="vs-stage" aria-label="Canvas" ref={stageRef}>
    {doc?<>
     {!preview&&<div className="vs-stage-bar"><strong>{meta.title||'Untitled'}</strong>
      <span className="vs-muted">{doc.kind==='page'?meta.route:doc.kind==='section'?(meta.placement?'On '+meta.placement.route:'Not placed yet'):kindLabel[doc.kind]}</span>
      <span className={'vs-status vs-status--'+doc.status}>{doc.status}</span>
      {sel&&<span className="vs-crumbs" aria-label="Selection path">{(()=>{const path:StudioNode[]=[];let cur:StudioNode|null=sel;while(cur){path.unshift(cur);const fp=findParent(tree,cur.id);cur=fp?.parent||null}return path.map(n=><button key={n.id} type="button" onClick={()=>setSelected(n.id)}>{n.name||blockMap[n.type]?.label||n.type}</button>)})()}</span>}
     </div>}
     <Canvas tree={tree} tokens={tokens} origin={SITE_ORIGIN} siteCSS={siteCSS} width={width} zoom={scale} selected={preview?null:selected} cms={cms} globals={globals} forceState={preview?'default':styleState} docKind={pageLike}
      onSelect={id=>{if(!preview){setSelected(id);if(id)setRightOpen(true)}}} onMove={onMove} onInsert={onInsert} onText={onText} onStyle={(id,c)=>onStyle(id,c)}
      onPickImage={id=>{const n=findNode(tree,id);if(!n||!canEdit)return;setPicker({kind:n.type==='video'?'video':'image',cb:(url,alt)=>update({...n,props:{...n.props,src:url,...(alt&&!n.props.alt?{alt}:{})}},'Replace image')})}}
      playSignal={playSignal} canEdit={canEdit} onKey={onKey}/>
     {sel&&canEdit&&<div className="vs-selbar" role="toolbar" aria-label="Selected block">
      <button type="button" onClick={()=>dup(sel.id)} title="Duplicate (Ctrl+D)"><I n="duplicate" s={15}/><span>Duplicate</span></button>
      <button type="button" onClick={copyNode} title="Copy (Ctrl+C)"><I n="copy" s={15}/><span>Copy</span></button>
      <button type="button" onClick={pasteNode} title="Paste (Ctrl+V)"><I n="paste" s={15}/><span>Paste</span></button>
      <button type="button" onClick={copyStyle} title="Copy style (Ctrl+Alt+C)"><I n="brush" s={15}/><span>Copy style</span></button>
      <button type="button" onClick={pasteStyle} title="Paste style (Ctrl+Alt+V)"><I n="wand" s={15}/><span>Paste style</span></button>
      {sel.globalRef?<button type="button" onClick={detachGlobal}><I n="unlock" s={15}/><span>Detach global</span></button>:doc.kind!=='global'&&<button type="button" onClick={saveAsGlobal}><I n="cloud" s={15}/><span>Make global</span></button>}
      <button type="button" onClick={()=>setDialog('saveTemplate')}><I n="folder" s={15}/><span>Save as template</span></button>
      <button type="button" className="danger" onClick={()=>del(sel.id)} title="Delete"><I n="trash" s={15}/><span>Delete</span></button>
     </div>}
    </>:<div className="vs-empty vs-empty--stage">
     <h2>Build a page or a section</h2><p>Pages get their own web address. Sections are placed on an existing coded page, for example under the About page’s first block.</p>
     {rights.edit&&<div className="vs-row-gap"><button type="button" className="vs-btn vs-btn--primary" onClick={()=>setDialog('newPage')}><I n="plus" s={15}/>New page</button><button type="button" className="vs-btn" onClick={()=>setDialog('newSection')}><I n="plus" s={15}/>Section on a coded page</button></div>}
    </div>}
   </main>

   {!preview&&doc&&<aside className={'vs-right'+(rightOpen?'':' is-collapsed')} aria-label="Inspector">
    <button type="button" className="vs-collapse vs-collapse--right" aria-label={rightOpen?'Collapse inspector':'Expand inspector'} onClick={()=>setRightOpen(o=>!o)}><I n={rightOpen?'chevronRight':'chevronLeft'} s={16}/></button>
    {rightOpen&&(sel?<>
     {sel.globalRef&&<p className="vs-note">This is a global component. Edit it once from Pages, Global components, and every page that uses it updates.</p>}
     {sel.locked&&<p className="vs-note">This layer is locked. Unlock it in Layers to change it.</p>}
     <Inspector key={sel.id} node={sel} bp={bp} state={styleState} setBp={setDevice} setState={setStyleState} tokens={tokens} origin={SITE_ORIGIN}
      onChange={n=>update(n,'Content')} pickMedia={(cb,kind='image')=>setPicker({kind,cb})} onPreviewAnimation={()=>setPlaySignal(x=>x+1)} canEdit={canEdit&&!sel.locked}/>
    </>:<DocSettings doc={doc} meta={meta} canEdit={canEdit} onChange={setMetaDirty} backend={backend} pickImage={cb=>setPicker({kind:'image',cb})}/>)}
   </aside>}
  </div>}

  {picker&&<div className="vs-modal" role="dialog" aria-modal="true" aria-label="Choose media"><div className="vs-modal-card vs-modal-card--wide">
   <MediaManager backend={backend} origin={SITE_ORIGIN} kind={picker.kind} onClose={()=>setPicker(null)} onPick={(url,alt)=>{picker.cb(url,alt);setPicker(null)}}/></div></div>}
  {dialog==='publish'&&doc&&<PublishDialog doc={doc} onClose={()=>setDialog(null)} onPublish={publish}/>}
  {dialog==='history'&&doc&&<HistoryDrawer backend={backend} doc={doc} rights={rights} onClose={()=>setDialog(null)} onChanged={async()=>{await open(doc.id);await refreshDocs()}} flash={flash} fail={fail}/>}
  {dialog==='saveVersion'&&doc&&<PromptDialog title="Save a version" label="What changed? (helps you find it later)" initial="" submit="Save version" onClose={()=>setDialog(null)}
   onSubmit={async r=>{await flush();try{await backend.snapshot(doc.id,r||'Saved version');setDialog(null);flash('Version saved.')}catch(e){fail(e)}}}/>}
  {dialog==='saveTemplate'&&doc&&<PromptDialog title="Save as template" label="Template name" initial={sel?.name||meta.title} submit="Save template" onClose={()=>setDialog(null)}
   extra={sel?'Saves the selected block. Deselect to save the whole page.':'Saves the whole page as a starting point for new pages.'}
   onSubmit={async name=>{if(!name)return;try{await backend.create('template',name.slice(0,80),{draft:(sel?[sel]:tree).map(reId)});await refreshDocs();setDialog(null);flash('Template saved.')}catch(e){fail(e)}}}/>}
  {dialog==='newPage'&&<NewDocDialog kind="page" docs={docs} backend={backend} onClose={()=>setDialog(null)} onCreate={(t,o)=>createDoc('page',t,o)}/>}
  {dialog==='newSection'&&<NewDocDialog kind="section" docs={docs} backend={backend} onClose={()=>setDialog(null)} onCreate={(t,o)=>createDoc('section',t,o)}/>}
  {phone&&mode==='build'&&!preview&&<nav className="vs-phonebar" aria-label="Editor panels">
   {([['pages','Pages','pages'],['add','Add','plus'],['layers','Layers','layers']] as [LeftTab,string,string][]).map(([t,l,ic])=><button key={t} type="button" aria-pressed={pane==='left'&&left===t} onClick={()=>{setLeft(t);setLeftOpen(true);setPane(pane==='left'&&left===t?'canvas':'left')}}><I n={ic} s={19}/><span>{l}</span></button>)}
   <button type="button" aria-pressed={pane==='canvas'} onClick={()=>setPane('canvas')}><I n="mobile" s={19}/><span>Page</span></button>
   <button type="button" aria-pressed={pane==='right'} disabled={!doc} onClick={()=>setPane(pane==='right'?'canvas':'right')}><I n="brush" s={19}/><span>{sel?'Style':'Settings'}</span></button>
  </nav>}
  {overlay==='palette'&&<CommandPalette commands={buildCommands()} onClose={()=>setOverlay(null)}/>}
  {overlay==='keys'&&<ShortcutsDialog onClose={()=>setOverlay(null)}/>}
  {overlay==='find'&&doc&&<FindReplaceDialog tree={tree} canEdit={canEdit} onClose={()=>setOverlay(null)} onSelect={id=>{setSelected(id);setRightOpen(true)}}
    onReplace={(q,r,o)=>{const res=replaceInTree(tree,q,r,o);if(res.count){commit(res.tree,'Replace “'+q.slice(0,20)+'”');flash(res.count+' replaced. Undo with Ctrl+Z.')}else flash('Nothing to replace.');return res.count}}/>}
  {toast&&<div className="vs-toast" role="status" aria-live="polite">{toast}</div>}
 </div>;
}

/* ---------------- pieces ---------------- */
function FindReplaceDialog({tree,canEdit,onClose,onSelect,onReplace}:{tree:StudioNode[];canEdit:boolean;onClose:()=>void;onSelect:(id:string)=>void;onReplace:(q:string,r:string,o:FindOptions)=>number}){
 const [q,setQ]=useState('');const [r,setR]=useState('');const [o,setO]=useState<FindOptions>({});const [at,setAt]=useState(-1);
 const hits=useMemo(()=>findInTree(tree,q,o),[tree,q,o]);
 const go=(d:number)=>{if(!hits.length)return;const n=at<0?(d>0?0:hits.length-1):(at+d+hits.length)%hits.length;setAt(n);onSelect(hits[n].nodeId)};
 return <div className="vs-findbar" role="dialog" aria-label="Find and replace" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose()}}}>
  <div className="vs-findbar-row"><I n="search" s={14}/><input className="vs-text" autoFocus placeholder="Find on this page" aria-label="Find" value={q} onChange={e=>{setQ(e.target.value);setAt(-1)}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();go(e.shiftKey?-1:1)}}}/>
   <span className="vs-muted vs-small" aria-live="polite">{q?(hits.length?(at<0?hits.length+(hits.length===1?' match':' matches'):(Math.min(at,hits.length-1)+1)+' of '+hits.length):'No matches'):''}</span>
   <button type="button" className="vs-icon-btn" aria-label="Previous match" onClick={()=>go(-1)} disabled={!hits.length}><I n="up" s={14}/></button>
   <button type="button" className="vs-icon-btn" aria-label="Next match" onClick={()=>go(1)} disabled={!hits.length}><I n="down" s={14}/></button>
   <button type="button" className="vs-icon-btn" aria-label="Close" onClick={onClose}><I n="close" s={14}/></button></div>
  {canEdit&&<div className="vs-findbar-row"><I n="wand" s={14}/><input className="vs-text" placeholder="Replace with" aria-label="Replace with" value={r} onChange={e=>setR(e.target.value)}/>
   <button type="button" className="vs-btn vs-small" disabled={!hits.length} onClick={()=>onReplace(q,r,o)}>Replace all</button></div>}
  <div className="vs-findbar-row vs-small"><label className="vs-check"><input type="checkbox" checked={!!o.matchCase} onChange={e=>setO(x=>({...x,matchCase:e.target.checked}))}/> Match case</label>
   <label className="vs-check"><input type="checkbox" checked={!!o.wholeWord} onChange={e=>setO(x=>({...x,wholeWord:e.target.checked}))}/> Whole words</label>
   <span className="vs-muted">Links, images and global components are left alone.</span></div>
 </div>;
}
function SaveBadge({state,error,onRetry,onReload}:{state:SaveState;error:string;onRetry:()=>void;onReload:()=>void}){
 const map:Record<SaveState,[string,string]>={saved:['Saved','check'],saving:['Saving…','cloud'],dirty:['Unsaved changes','cloud'],publishing:['Publishing…','cloud'],published:['Published','check'],error:['Failed to save','alert'],conflict:['Changed elsewhere','alert']};
 const [label,icon]=map[state];
 return <span className={'vs-save vs-save--'+state} role="status" aria-live="polite" title={error||label}><I n={icon} s={14}/>{label}
  {state==='error'&&<button type="button" onClick={onRetry}>Retry</button>}{state==='conflict'&&<button type="button" onClick={onReload}>Reload</button>}</span>;
}
function PagesPanel({docs,current,counts,canEdit,onOpen,onNewPage,onNewSection,onDuplicate,onArchive,onRestyle}:{docs:DocSummary[];current:string|null;counts:Record<string,number>;canEdit:boolean;onOpen:(id:string)=>void;onNewPage:()=>void;onNewSection:()=>void;onDuplicate:(d:DocSummary)=>void;onArchive:(d:DocSummary)=>void;onRestyle:()=>void}){
 const [q,setQ]=useState('');const list=docs.filter(d=>d.kind!=='tokens'&&(!q||(d.title+' '+(d.route||'')+' '+(d.placement?.route||'')).toLowerCase().includes(q.toLowerCase())));
 return <div className="vs-pages">
  <div className="vs-panel-head"><h2>Pages</h2>{canEdit&&<div className="vs-row-gap"><button type="button" className="vs-btn vs-small" onClick={onNewPage}><I n="plus" s={13}/>Page</button><button type="button" className="vs-btn-ghost vs-small" onClick={onNewSection}><I n="plus" s={13}/>Section</button></div>}</div>
  <input className="vs-text" type="search" placeholder="Search pages" aria-label="Search pages" value={q} onChange={e=>setQ(e.target.value)}/>
  {(['page','section','global','template'] as StudioDocKind[]).map(k=>{const items=list.filter(d=>d.kind===k);if(!items.length&&k!=='page')return null;
   return <section key={k}><h3>{kindLabel[k]} <small>{counts[k]||0}</small></h3>
    {items.length?<ul className="vs-doc-list">{items.map(d=><li key={d.id} className={current===d.id?'is-current':''}>
     <button type="button" className="vs-doc" onClick={()=>onOpen(d.id)}><span>{d.title}</span><small>{d.kind==='page'?d.route:d.kind==='section'?(d.placement?d.placement.route:'Not placed'):'Updated '+fmt(d.updated_at)}</small></button>
     <span className={'vs-dot vs-dot--'+d.status} title={d.status}/>
     {canEdit&&<span className="vs-doc-actions"><button type="button" aria-label={'Duplicate '+d.title} title="Duplicate" onClick={()=>onDuplicate(d)}><I n="duplicate" s={14}/></button><button type="button" aria-label={'Archive '+d.title} title="Archive" onClick={()=>onArchive(d)}><I n="trash" s={14}/></button></span>}
    </li>)}</ul>:<p className="vs-muted vs-small">No Studio pages yet.</p>}</section>})}
  <section><h3>Coded pages</h3><p className="vs-muted vs-small">The existing website pages. Restyle their text, colours and images, or add a Studio section to them.</p>
   <button type="button" className="vs-btn-ghost vs-small" onClick={onRestyle}><I n="brush" s={13}/>Restyle coded pages</button></section>
 </div>;
}
function AddPanel({canEdit,onAdd,onPreset}:{canEdit:boolean;onAdd:(t:string)=>void;onPreset:(i:number)=>void}){
 const [q,setQ]=useState('');const cats=['Layout','Basic','Advanced','Landshop'] as const;
 const drag=(type:string)=>(e:React.DragEvent)=>{e.dataTransfer.setData('application/x-landshop-block',type);e.dataTransfer.effectAllowed='copy';(window as unknown as {__vsDragType?:string}).__vsDragType=type};
 const end=()=>{(window as unknown as {__vsDragType?:string}).__vsDragType=undefined};
 if(!canEdit)return <p className="vs-muted vs-padded">Open a page you can edit to add blocks.</p>;
 return <div className="vs-add">
  <input className="vs-text" type="search" placeholder="Search blocks" aria-label="Search blocks" value={q} onChange={e=>setQ(e.target.value)}/>
  <p className="vs-muted vs-small">Drag onto the canvas, or click to add after the selected block.</p>
  {!q&&<section><h3>Ready-made sections</h3><div className="vs-presets">{sectionPresets.map((p,i)=><button key={p.name} type="button" draggable onDragStart={drag('preset:'+i)} onDragEnd={end} onClick={()=>onPreset(i)}>{p.name}</button>)}</div></section>}
  {cats.map(c=>{const list=blocks.filter(b=>b.category===c&&b.type!=='column'&&(!q||b.label.toLowerCase().includes(q.toLowerCase())));if(!list.length)return null;
   return <section key={c}><h3>{c==='Landshop'?'Landshop blocks':c}</h3><div className="vs-blocks">{list.map(b=><button key={b.type} type="button" className="vs-block" draggable onDragStart={drag(b.type)} onDragEnd={end} onClick={()=>onAdd(b.type)} data-block={b.type}>
    <BlockGlyph type={b.type}/><span>{b.label}</span></button>)}</div></section>})}
 </div>;
}
/** Small line pictogram for each block, drawn like the website icons. */
function BlockGlyph({type}:{type:string}){const d:Record<string,string>={section:'M3 5h18v14H3z',container:'M5 5h14v14H5z',columns:'M3 5h8v14H3zM13 5h8v14h-8z',heading:'M6 5v14M18 5v14M6 12h12',paragraph:'M4 7h16M4 12h16M4 17h10',richtext:'M4 7h16M4 12h10M4 17h16',
 image:'M3 5h18v14H3zM21 16l-5-5-9 8',video:'M3 6h13v12H3zM16 10l5-3v10l-5-3',button:'M3 8h18v8H3zM8 12h8',icon:'M12 3l2.7 5.6 6.3.9-4.5 4.4 1 6.1-5.5-2.9L6.5 20l1-6.1L3 9.5l6.3-.9z',divider:'M3 12h18',spacer:'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4',list:'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
 badge:'M4 8h16v8H4z',gallery:'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z',slider:'M3 6h18v12H3zM8 21h.01M12 21h.01M16 21h.01',testimonials:'M4 5h16v11H9l-5 4z',stats:'M4 20V10M10 20V4M16 20v-7M22 20H2',pricing:'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
 cta:'M3 7h18v10H3zM14 12h4',accordion:'M3 5h18v4H3zM3 11h18v4H3zM3 17h18v2H3z',tabs:'M3 8h18v12H3zM3 8V4h6v4M9 4h6v4',popup:'M5 5h14v14H5zM15 9l-6 6M9 9l6 6',map:'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',social:'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4'};
 return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d[type]||'M3 3h18v18H3zM3 9h18M9 21V9'}/></svg>}

function DocSettings({doc,meta,canEdit,onChange,backend,pickImage}:{doc:StudioDocument;meta:Meta;canEdit:boolean;onChange:(m:Partial<Meta>)=>void;backend:StudioBackend;pickImage:(cb:(url:string)=>void)=>void}){
 const seo=meta.seo;const setSeo=(s:Partial<SeoFields>)=>onChange({seo:{...seo,...s}});
 return <div className="vs-docsettings">
  <h2>{doc.kind==='page'?'Page settings':doc.kind==='section'?'Section settings':'Settings'}</h2>
  <p className="vs-muted vs-small">Select a block on the canvas to style it. These settings apply to the whole {doc.kind}.</p>
  <label className="vs-field"><span>Name</span><input className="vs-text" value={meta.title} disabled={!canEdit} maxLength={120} onChange={e=>onChange({title:e.target.value})}/></label>
  {doc.kind==='page'&&<><label className="vs-field"><span>Web address</span><input className="vs-text" value={meta.route||''} disabled={!canEdit} onChange={e=>onChange({route:e.target.value.toLowerCase()})} aria-invalid={!!meta.route&&!studioRoute(meta.route)}/>
    {meta.route&&!studioRoute(meta.route)&&<small className="vs-error">Use lower-case words with dashes, like /offers/famous-gardens. Existing page addresses cannot be used.</small>}</label>
   <h3>Search and sharing</h3>
   <label className="vs-field"><span>Search title <small>{(seo.title||'').length}/60</small></span><input className="vs-text" value={seo.title||''} disabled={!canEdit} maxLength={120} onChange={e=>setSeo({title:e.target.value})}/></label>
   <label className="vs-field"><span>Search description <small>{(seo.description||'').length}/160</small></span><textarea className="vs-textarea" rows={3} value={seo.description||''} disabled={!canEdit} maxLength={320} onChange={e=>setSeo({description:e.target.value})}/></label>
   <div className="vs-field"><span>Sharing image</span><div className="vs-row-gap">{seo.ogImage&&<img className="vs-thumb" src={seo.ogImage.startsWith('/')?SITE_ORIGIN+seo.ogImage:seo.ogImage} alt=""/>}<button type="button" className="vs-btn-ghost vs-small" disabled={!canEdit} onClick={()=>pickImage(url=>setSeo({ogImage:url}))}>{seo.ogImage?'Replace':'Choose image'}</button>{seo.ogImage&&<button type="button" className="vs-btn-ghost vs-small" disabled={!canEdit} onClick={()=>setSeo({ogImage:undefined})}>Remove</button>}</div></div>
   <label className="vs-field"><span>Canonical address (optional)</span><input className="vs-text" value={seo.canonical||''} placeholder={SITE_ORIGIN+(meta.route||'')} disabled={!canEdit} onChange={e=>setSeo({canonical:e.target.value||undefined})}/></label>
   <label className="vs-check"><input type="checkbox" checked={!!seo.noindex} disabled={!canEdit} onChange={e=>setSeo({noindex:e.target.checked||undefined})}/> Hide from search engines</label>
   <div className="vs-serp" aria-label="Search result preview"><span>{SITE_ORIGIN.replace('https://','')}{meta.route}</span><strong>{seo.title||meta.title}</strong><p>{seo.description||'Add a description so people know what the page is about.'}</p></div>
  </>}
  {doc.kind==='section'&&<PlacementEditor placement={meta.placement} canEdit={canEdit} backend={backend} onChange={p=>onChange({placement:p})}/>}
  {doc.kind==='global'&&<p className="vs-note">Changes here show on every page that uses this component once you publish it.</p>}
  {doc.kind==='template'&&<p className="vs-note">Templates are starting points. They never appear on the website by themselves.</p>}
 </div>;
}
type AnchorOption={value:string;label:string};
function PlacementEditor({placement,canEdit,backend,onChange}:{placement:Placement|null;canEdit:boolean;backend:StudioBackend;onChange:(p:Placement)=>void}){
 const p:Placement=placement||{route:'/about',anchor:'',position:'end'};
 const [anchors,setAnchors]=useState<AnchorOption[]>([]);const [msg,setMsg]=useState('');
 useEffect(()=>{let gone=false;setMsg('Reading the page…');setAnchors([]);
  backend.snapshotHTML(p.route).then(html=>{if(gone)return;setAnchors(listAnchors(html));setMsg('')}).catch(e=>{if(!gone)setMsg(e instanceof Error?e.message:'Could not read the page.')});
  return()=>{gone=true}},[p.route,backend]);
 return <div className="vs-placement"><h3>Where it appears</h3>
  <label className="vs-field"><span>Coded page</span><select className="vs-select" value={codedPages.includes(p.route)?p.route:'__other'} disabled={!canEdit} onChange={e=>{const v=e.target.value;onChange({...p,route:v==='__other'?p.route:v,anchor:''})}}>
   {codedPages.map(r=><option key={r} value={r}>{r==='/'?'Homepage':r}</option>)}<option value="__other">Other address…</option></select></label>
  {!codedPages.includes(p.route)&&<label className="vs-field"><span>Address</span><input className="vs-text" value={p.route} disabled={!canEdit} onChange={e=>onChange({...p,route:e.target.value})}/></label>}
  <label className="vs-field"><span>Next to</span><select className="vs-select" value={p.anchor} disabled={!canEdit} onChange={e=>onChange({...p,anchor:e.target.value})}>
   <option value="">The page’s main content</option>{anchors.map(a=><option key={a.value} value={a.value}>{a.label}</option>)}</select>{msg&&<small className="vs-muted">{msg}</small>}</label>
  <label className="vs-field"><span>Position</span><select className="vs-select" value={p.position} disabled={!canEdit} onChange={e=>onChange({...p,position:e.target.value as Placement['position']})}>
   {p.anchor?<><option value="after">After it</option><option value="before">Before it</option><option value="start">Inside, at the top</option><option value="end">Inside, at the bottom</option></>:<><option value="end">At the end of the page content</option><option value="start">At the start of the page content</option></>}</select></label>
  <p className="vs-muted vs-small">The header, hero slider, newsletter strip and footer are protected, so sections never go inside them.</p>
 </div>;
}
/** Lists the blocks of a coded page's content root, using the same rules as the website's placement code. */
export function listAnchors(html:string):AnchorOption[]{
 const d=new DOMParser().parseFromString(html,'text/html');
 const kids=Array.from(d.body.children).filter(e=>!['SCRIPT','STYLE','NEXT-ROUTE-ANNOUNCER','FOOTER','BUTTON','NOSCRIPT','TEMPLATE'].includes(e.tagName)&&!e.matches('.ls-site-chrome,.ls-crumb-band,.ls24-newsletter-section,[data-studio-slot],.ls-scroll-dir')&&!e.querySelector(':scope > header'));
 const root=kids.find(e=>e.tagName==='MAIN')||kids.find(e=>e.querySelector('main'))?.querySelector('main')||kids[0];if(!root)return [];
 return Array.from(root.children).slice(0,60).map((el,i)=>{const h=el.querySelector('h1,h2,h3');const text=(h?.textContent||el.textContent||'').replace(/\s+/g,' ').trim().slice(0,48);
  const protectedHero=el.matches('[class*="hero"],[class*="slider"]');return {value:'section-'+(i+1),label:'Block '+(i+1)+(text?': '+text:'')+(protectedHero?' (protected hero)':'')}});
}
function PublishDialog({doc,onClose,onPublish}:{doc:StudioDocument;onClose:()=>void;onPublish:(reason:string,at:string|null)=>Promise<void>}){
 const [reason,setReason]=useState('');const [when,setWhen]=useState<'now'|'later'>('now');const [at,setAt]=useState(()=>{const d=new Date(Date.now()+86400000);d.setMinutes(0,0,0);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)});const [busy,setBusy]=useState(false);
 const atIso=when==='later'?new Date(at).toISOString():null;const bad=when==='later'&&(!at||new Date(at).getTime()<Date.now()+60000);
 return <div className="vs-modal" role="dialog" aria-modal="true" aria-labelledby="vs-pub-title"><div className="vs-modal-card">
  <h2 id="vs-pub-title">Publish “{doc.title}”</h2>
  <p className="vs-muted">{doc.kind==='page'?'The page goes live at '+SITE_ORIGIN+(doc.route||'')+'.':doc.kind==='section'?'The section appears on '+(doc.placement?.route||'its page')+'.':doc.kind==='global'?'Every page that uses this component updates.':'This is saved as the live version.'} You can roll back from History at any time.</p>
  <label className="vs-field"><span>What changed?</span><input className="vs-text" value={reason} maxLength={200} placeholder="For example: new December offer banner" onChange={e=>setReason(e.target.value)} autoFocus/></label>
  <div className="vs-field" role="radiogroup" aria-label="When"><label className="vs-check"><input type="radio" checked={when==='now'} onChange={()=>setWhen('now')}/> Publish now</label>
   <label className="vs-check"><input type="radio" checked={when==='later'} onChange={()=>setWhen('later')}/> Schedule for later</label>
   {when==='later'&&<input className="vs-text" type="datetime-local" value={at} onChange={e=>setAt(e.target.value)} aria-label="Publish date and time"/>}{bad&&<small className="vs-error">Pick a time at least a minute from now.</small>}</div>
  <div className="vs-modal-actions"><button type="button" className="vs-btn-ghost" onClick={onClose}>Cancel</button>
   <button type="button" className="vs-btn vs-btn--primary" disabled={busy||bad} onClick={async()=>{setBusy(true);await onPublish(reason.trim()||'Published',atIso);setBusy(false)}}>{busy?'Publishing…':when==='later'?'Schedule':'Publish now'}</button></div>
 </div></div>;
}
function HistoryDrawer({backend,doc,rights,onClose,onChanged,flash,fail}:{backend:StudioBackend;doc:StudioDocument;rights:Rights;onClose:()=>void;onChanged:()=>Promise<void>;flash:(m:string)=>void;fail:(e:unknown)=>void}){
 const [list,setList]=useState<Version[]|null>(null);
 const load=useCallback(async()=>{try{setList(await backend.versions(doc.id))}catch(e){fail(e)}},[backend,doc.id,fail]);useEffect(()=>{void load()},[load]);
 const now=new Date().toISOString();const live=list?.find(v=>v.kind!=='snapshot'&&v.publish_at<=now);
 return <div className="vs-drawer" role="dialog" aria-modal="true" aria-label="Version history"><div className="vs-drawer-card">
  <header><h2>History</h2><button type="button" className="vs-icon-btn" onClick={onClose} aria-label="Close"><I n="close"/></button></header>
  <p className="vs-muted vs-small">Restore copies a version into your draft. Roll back makes an old version live again straight away.</p>
  {!list?<p className="vs-muted">Loading…</p>:!list.length?<p className="vs-muted">No versions yet. Publishing or “Save version” adds one.</p>:<ol className="vs-versions">{list.map(v=>{const pending=v.kind==='published'&&v.publish_at>now;
   return <li key={v.id} className={v===live?'is-live':''}><div><strong>{v.reason||v.title}</strong><small>{pending?'Scheduled for '+fmt(v.publish_at):fmt(v.created_at)} · {v===live?'Live now':pending?'Scheduled':v.kind==='published'?'Was live':v.kind==='unpublished'?'Taken offline':'Saved version'}</small></div>
    <div className="vs-row-gap">
     {v.kind!=='unpublished'&&rights.edit&&<button type="button" className="vs-btn-ghost vs-small" onClick={async()=>{if(!window.confirm('Replace your current draft with this version? Your draft is saved as a version first.'))return;try{await backend.snapshot(doc.id,'Before restoring');await backend.restore(v.id);await onChanged();await load();flash('Version restored into your draft.')}catch(e){fail(e)}}}>Restore</button>}
     {rights.publish&&v.kind!=='unpublished'&&!pending&&v!==live&&<button type="button" className="vs-btn-ghost vs-small" onClick={async()=>{if(!window.confirm('Make this version live now?'))return;try{await backend.rollback(v.id,'Rolled back to '+fmt(v.created_at));await load();await onChanged();flash('Rolled back. Live within a minute.')}catch(e){fail(e)}}}>Roll back</button>}
     {rights.publish&&pending&&<button type="button" className="vs-btn-ghost vs-small danger" onClick={async()=>{try{await backend.cancelSchedule(v.id);await load();flash('Schedule cancelled.')}catch(e){fail(e)}}}>Cancel schedule</button>}
    </div></li>})}</ol>}
  {rights.publish&&live&&<button type="button" className="vs-btn-ghost danger" onClick={async()=>{if(!window.confirm('Take “'+doc.title+'” off the website? You can publish it again later.'))return;try{await backend.unpublish(doc.id,'Taken offline');await load();await onChanged();flash('Taken off the website.')}catch(e){fail(e)}}}>Take off the website</button>}
 </div></div>;
}
function PromptDialog({title,label,initial,submit,extra,onClose,onSubmit}:{title:string;label:string;initial:string;submit:string;extra?:string;onClose:()=>void;onSubmit:(v:string)=>void|Promise<void>}){
 const [v,setV]=useState(initial);
 return <div className="vs-modal" role="dialog" aria-modal="true" aria-label={title}><form className="vs-modal-card" onSubmit={e=>{e.preventDefault();void onSubmit(v.trim())}}>
  <h2>{title}</h2>{extra&&<p className="vs-muted">{extra}</p>}<label className="vs-field"><span>{label}</span><input className="vs-text" value={v} maxLength={200} onChange={e=>setV(e.target.value)} autoFocus/></label>
  <div className="vs-modal-actions"><button type="button" className="vs-btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="vs-btn vs-btn--primary">{submit}</button></div></form></div>;
}
function NewDocDialog({kind,docs,backend,onClose,onCreate}:{kind:'page'|'section';docs:DocSummary[];backend:StudioBackend;onClose:()=>void;onCreate:(title:string,o:{route?:string|null;placement?:Placement|null;draft?:StudioNode[]})=>Promise<void>}){
 const [title,setTitle]=useState('');const [route,setRoute]=useState('/');const [start,setStart]=useState(kind==='page'?'builtin:landing':'preset:0');const [placement,setPlacement]=useState<Placement>({route:'/about',anchor:'',position:'end'});const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const [templates,setTemplates]=useState<{id:string;title:string}[]>([]);
 useEffect(()=>{setTemplates(docs.filter(d=>d.kind==='template').map(d=>({id:d.id,title:d.title})))},[docs]);
 const slug=(t:string)=>'/'+t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60);
 async function build():Promise<StudioNode[]>{
  if(start.startsWith('builtin:'))return (builtInTemplates.find(t=>t.id===start.slice(8))||builtInTemplates[0]).build();
  if(start.startsWith('preset:'))return [reId(sectionPresets[Number(start.slice(7))].build())];
  if(start.startsWith('doc:')){const d=await backend.get(start.slice(4));return asTree(d.draft).map(reId)}
  return [];
 }
 return <div className="vs-modal" role="dialog" aria-modal="true" aria-label={kind==='page'?'New page':'New section'}><form className="vs-modal-card vs-modal-card--wide" onSubmit={async e=>{e.preventDefault();setErr('');
   if(!title.trim()){setErr('Give it a name.');return}if(kind==='page'&&!studioRoute(route)){setErr('Use an address like /offers/december, with lower-case words and dashes. Existing page addresses cannot be used.');return}
   setBusy(true);try{const draft=await build();await onCreate(title.trim(),kind==='page'?{route,draft}:{placement,draft})}finally{setBusy(false)}}}>
  <h2>{kind==='page'?'New page':'New section on a coded page'}</h2>
  <label className="vs-field"><span>Name</span><input className="vs-text" value={title} maxLength={120} autoFocus onChange={e=>{setTitle(e.target.value);if(kind==='page'&&(route==='/'||route===slug(title)))setRoute(slug(e.target.value))}}/></label>
  {kind==='page'&&<label className="vs-field"><span>Web address</span><input className="vs-text" value={route} onChange={e=>setRoute(e.target.value.toLowerCase())}/><small className="vs-muted">{SITE_ORIGIN}{route}</small></label>}
  {kind==='section'&&<PlacementEditor placement={placement} canEdit backend={backend} onChange={setPlacement}/>}
  <h3>Start from</h3>
  <div className="vs-starts" role="radiogroup">
   {(kind==='page'?builtInTemplates.map(t=>({v:'builtin:'+t.id,n:t.name,d:t.description})):sectionPresets.map((p,i)=>({v:'preset:'+i,n:p.name,d:'Ready-made section'}))).concat(templates.map(t=>({v:'doc:'+t.id,n:t.title,d:'Your saved template'}))).map(o=>
    <label key={o.v} className={'vs-start'+(start===o.v?' is-on':'')}><input type="radio" name="start" checked={start===o.v} onChange={()=>setStart(o.v)}/><strong>{o.n}</strong><small>{o.d}</small></label>)}
  </div>
  {err&&<p className="vs-error" role="alert">{err}</p>}
  <div className="vs-modal-actions"><button type="button" className="vs-btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="vs-btn vs-btn--primary" disabled={busy}>{busy?'Creating…':'Create'}</button></div>
 </form></div>;
}
