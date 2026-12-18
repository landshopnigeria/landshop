/**
 * Editor helpers with no React: find and replace across a page's text, sibling navigation,
 * and the on-this-computer draft backup that protects work when the network or database drops.
 */
import type {StudioNode} from '../../../../../packages/shared/studio/schema';

/* ---------- find and replace ---------- */
/** Props that hold addresses or media, never visible words: left alone by find and replace. */
const NON_TEXT=new Set(['src','href','poster','url','image','photo','logo','icon','name','slug','level','tag','variant','source','layout','columns','count','style','shape','loading','lat','lng','zoom','embed','target']);
export type FindOptions={matchCase?:boolean;wholeWord?:boolean};
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function findPattern(q:string,o:FindOptions={}):RegExp|null{
 if(!q)return null;const body=o.wholeWord?'(?<![\\p{L}\\p{N}])'+escape(q)+'(?![\\p{L}\\p{N}])':escape(q);
 return new RegExp(body,'gu'+(o.matchCase?'':'i'));
}
type Hit={nodeId:string;key:string;text:string};
/** Walks every visible string in a value (lists, rich text). `fn` returns the new string. */
function mapStrings(v:unknown,key:string,fn:(s:string,key:string)=>string):unknown{
 if(typeof v==='string')return NON_TEXT.has(key)?v:fn(v,key);
 if(Array.isArray(v))return v.map(x=>mapStrings(x,key,fn));
 if(v&&typeof v==='object'){const o=v as Record<string,unknown>;
  // Rich text: only text nodes carry words; marks, links and types stay as they are.
  if(o.type==='text'&&typeof o.text==='string')return {...o,text:fn(o.text,'text')};
  const out:Record<string,unknown>={};for(const [k,x] of Object.entries(o))out[k]=(k==='type'||k==='attrs'||k==='marks')?x:mapStrings(x,k,fn);return out}
 return v;
}
export function findInTree(tree:StudioNode[],q:string,o:FindOptions={}):Hit[]{
 const re=findPattern(q,o);if(!re)return [];const hits:Hit[]=[];
 const walk=(nodes:StudioNode[])=>{for(const n of nodes){if(!n.globalRef)for(const [k,v] of Object.entries(n.props||{}))mapStrings(v,k,(s,key)=>{re.lastIndex=0;const m=s.match(re);if(m)for(let i=0;i<m.length;i++)hits.push({nodeId:n.id,key,text:s});return s});
  if(n.children)walk(n.children)}};
 walk(tree);return hits;
}
export function replaceInTree(tree:StudioNode[],q:string,r:string,o:FindOptions={}):{tree:StudioNode[];count:number}{
 const re=findPattern(q,o);if(!re)return {tree,count:0};let count=0;
 const walk=(nodes:StudioNode[]):StudioNode[]=>nodes.map(n=>{let props=n.props;
  if(!n.globalRef&&n.props){const next:Record<string,unknown>={};let changed=false;
   for(const [k,v] of Object.entries(n.props)){const nv=mapStrings(v,k,s=>{re.lastIndex=0;return s.replace(re,()=>{count++;return r})});if(nv!==v&&JSON.stringify(nv)!==JSON.stringify(v))changed=true;next[k]=nv}
   if(changed)props=next}
  const children=n.children?walk(n.children):n.children;
  return props===n.props&&children===n.children?n:{...n,props,...(children?{children}:{})}});
 const out=walk(tree);return {tree:count?out:tree,count};
}

/* ---------- navigation ---------- */
export function siblingsOf(tree:StudioNode[],id:string):{list:StudioNode[];index:number;parent:StudioNode|null}|null{
 const walk=(list:StudioNode[],parent:StudioNode|null):ReturnType<typeof siblingsOf>=>{
  const i=list.findIndex(n=>n.id===id);if(i>=0)return {list,index:i,parent};
  for(const n of list)if(n.children){const r=walk(n.children,n);if(r)return r}return null};
 return walk(tree,null);
}

/* ---------- local draft backup ---------- */
export type Backup={rev:number;at:number;tree:StudioNode[];meta:unknown};
const KEY='vs-backup:';
export function writeBackup(docId:string,b:Backup){try{localStorage.setItem(KEY+docId,JSON.stringify(b))}catch{/* storage full or blocked: the server copy still applies */}}
export function readBackup(docId:string):Backup|null{try{const raw=localStorage.getItem(KEY+docId);if(!raw)return null;const b=JSON.parse(raw) as Backup;
 if(!b||!Array.isArray(b.tree)||typeof b.rev!=='number')return null;
 // Older than two weeks: too stale to offer.
 if(Date.now()-b.at>14*86400000){clearBackup(docId);return null}return b}catch{return null}}
export function clearBackup(docId:string){try{localStorage.removeItem(KEY+docId)}catch{}}
/** A backup is worth offering when it was made on top of the revision the server still has (or a newer one) and differs from it. */
export function backupWorthOffering(b:Backup|null,serverRev:number,serverTree:unknown,serverMeta:unknown):boolean{
 if(!b||b.rev<serverRev)return false;
 return JSON.stringify(b.tree)!==JSON.stringify(serverTree)||JSON.stringify(b.meta)!==JSON.stringify(serverMeta);
}

/** True when a database error means the editor's own tables are not installed yet. */
export const tablesMissing=(e:unknown)=>{const m=e instanceof Error?e.message:String(e);return /PGRST20[25]|could not find the (table|function)|relation .*studio_.* does not exist|schema cache/i.test(m)};
