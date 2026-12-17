/**
 * Rich text is stored as a small, TipTap-compatible JSON tree and rendered by our own
 * renderer. Only these nodes and marks survive cleaning; HTML is never stored.
 */
import {safeLink} from './safety';
export type RichMark={type:'bold'|'italic'|'underline'|'strike'|'code'|'link';attrs?:{href?:string}};
export type RichNode={type:string;text?:string;marks?:RichMark[];attrs?:Record<string,unknown>;content?:RichNode[]};
export type RichDoc={type:'doc';content:RichNode[]};
const BLOCKS=new Set(['paragraph','heading','bulletList','orderedList','listItem','blockquote','hardBreak','horizontalRule','text']);
const MARKS=new Set(['bold','italic','underline','strike','code','link']);
function cleanNode(n:RichNode,depth:number):RichNode|null{
 if(!n||typeof n!=='object'||!BLOCKS.has(n.type)||depth>8)return null;
 if(n.type==='text'){if(typeof n.text!=='string'||!n.text)return null;const out:RichNode={type:'text',text:n.text.slice(0,5000)};
  const marks=(Array.isArray(n.marks)?n.marks:[]).filter(m=>m&&MARKS.has(m.type)).map(m=>m.type==='link'?(safeLink(m.attrs?.href)&&m.attrs?.href?{type:'link' as const,attrs:{href:m.attrs.href}}:null):{type:m.type}).filter(Boolean) as RichMark[];
  if(marks.length)out.marks=marks;return out}
 const out:RichNode={type:n.type};
 if(n.type==='heading'){const l=Number(n.attrs?.level);out.attrs={level:[2,3,4].includes(l)?l:2}}
 if(n.type==='orderedList'){const s=Number(n.attrs?.start);if(s>1&&s<1000)out.attrs={start:Math.round(s)}}
 if(Array.isArray(n.content)){const kids=n.content.slice(0,500).map(c=>cleanNode(c,depth+1)).filter(Boolean) as RichNode[];if(kids.length)out.content=kids}
 return out;
}
export function cleanRichText(doc:RichDoc|undefined|null):RichDoc{
 if(!doc||doc.type!=='doc'||!Array.isArray(doc.content))return {type:'doc',content:[]};
 return {type:'doc',content:doc.content.slice(0,500).map(c=>cleanNode(c,0)).filter(Boolean) as RichNode[]};
}
export function richTextToPlain(doc:RichDoc):string{const out:string[]=[];const go=(n:RichNode)=>{if(n.text)out.push(n.text);n.content?.forEach(go);if(['paragraph','heading','listItem'].includes(n.type))out.push('\n')};doc.content.forEach(go);return out.join('').trim()}
