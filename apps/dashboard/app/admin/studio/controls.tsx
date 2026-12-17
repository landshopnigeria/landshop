'use client';
import I from './StudioIcon';
/** Inspector controls: unit fields, colour, box (margin/padding), corners, borders, gradients, shadows. */
import {useEffect,useId,useState,type ReactNode} from 'react';

export const UNITS=['px','%','rem','em','vw','vh','auto'];
export function splitUnit(v:string|undefined,fallbackUnit='px'):{num:string;unit:string}{
 if(!v)return {num:'',unit:fallbackUnit};if(v==='auto')return {num:'',unit:'auto'};
 const m=v.match(/^(-?\d*\.?\d+)([a-z%]*)$/);return m?{num:m[1],unit:m[2]||fallbackUnit}:{num:v,unit:''};
}

export function Row({label,children,hint}:{label:string;children:ReactNode;hint?:string}){
 return <div className="vs-row"><span className="vs-row-label" title={hint}>{label}</span><div className="vs-row-ctl">{children}</div></div>;
}

/** Number + unit. Arrow keys nudge by 1 (Shift = 10). Empty clears the property. */
export function UnitInput({value,onChange,placeholder,units=UNITS,label,min,step=1}:{value?:string;onChange:(v:string)=>void;placeholder?:string;units?:string[];label:string;min?:number;step?:number}){
 const {num,unit}=splitUnit(value,units[0]);const [draft,setDraft]=useState(num);
 useEffect(()=>setDraft(num),[num]);
 const commit=(n:string,u:string)=>{if(u==='auto'){onChange('auto');return}if(n.trim()===''){onChange('');return}
  if(/^-?\d*\.?\d+$/.test(n.trim()))onChange(n.trim()+(u||''));else if(/^[a-z-]+(\(.*\))?$/i.test(n.trim()))onChange(n.trim())};
 const custom=!units.includes(unit)&&unit!=='';
 return <span className="vs-unit">
  <input aria-label={label} value={unit==='auto'?'':draft} placeholder={placeholder?splitUnit(placeholder).num||placeholder:''} inputMode="decimal" disabled={unit==='auto'}
   onChange={e=>setDraft(e.target.value)} onBlur={()=>commit(draft,unit)} onKeyDown={e=>{
    if(e.key==='Enter'){commit(draft,unit);(e.target as HTMLInputElement).blur()}
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();const base=Number(draft||splitUnit(placeholder).num||0)||0;let next=base+(e.key==='ArrowUp'?1:-1)*(e.shiftKey?10:step);if(min!==undefined)next=Math.max(min,next);const s=String(Math.round(next*100)/100);setDraft(s);commit(s,unit)}}}/>
  <select aria-label={label+' unit'} value={custom?'':unit} onChange={e=>commit(draft||(e.target.value==='auto'?'':'0'),e.target.value)}>{custom&&<option value="">{unit}</option>}{units.map(u=><option key={u} value={u}>{u}</option>)}</select>
 </span>;
}

export function TextInput({value,onChange,placeholder,label,list}:{value?:string;onChange:(v:string)=>void;placeholder?:string;label:string;list?:string[]}){
 const [d,setD]=useState(value||'');const id=useId();useEffect(()=>setD(value||''),[value]);
 return <><input className="vs-text" aria-label={label} value={d} placeholder={placeholder} list={list?id:undefined} onChange={e=>setD(e.target.value)} onBlur={()=>{if(d!==(value||''))onChange(d.trim())}} onKeyDown={e=>{if(e.key==='Enter'){onChange(d.trim());(e.target as HTMLInputElement).blur()}}}/>{list&&<datalist id={id}>{list.map(x=><option key={x} value={x}/>)}</datalist>}</>;
}
export function Select({value,onChange,options,label,placeholder}:{value?:string;onChange:(v:string)=>void;options:[string,string][];label:string;placeholder?:string}){
 return <select className="vs-select" aria-label={label} value={value||''} onChange={e=>onChange(e.target.value)}><option value="">{placeholder||'—'}</option>{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>;
}
/** Icon-style segmented buttons (text labels; compact). */
export function Segmented({value,onChange,options,label}:{value?:string;onChange:(v:string)=>void;options:[string,string,string?][];label:string}){
 return <div className="vs-seg" role="group" aria-label={label}>{options.map(([v,l,title])=><button type="button" key={v} aria-pressed={value===v} title={title||l} onClick={()=>onChange(value===v?'':v)}>{l}</button>)}</div>;
}

/* ---------- Colour ---------- */
const hexRe=/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
export function toHex(c:string):{hex:string;alpha:number}{
 if(hexRe.test(c)){let h=c.slice(1);if(h.length===3)h=h.split('').map(x=>x+x).join('');const a=h.length===8?parseInt(h.slice(6),16)/255:1;return {hex:'#'+h.slice(0,6),alpha:Math.round(a*100)/100}}
 const m=c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);if(m){const h='#'+[m[1],m[2],m[3]].map(x=>Number(x).toString(16).padStart(2,'0')).join('');return {hex:h,alpha:m[4]!==undefined?Number(m[4]):1}}
 return {hex:'#000000',alpha:1};
}
export function rgba(hex:string,alpha:number){const h=hex.slice(1);const [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));return alpha>=1?hex:'rgba('+r+', '+g+', '+b+', '+Math.round(alpha*100)/100+')'}
export function ColorInput({value,onChange,label,swatches,placeholder}:{value?:string;onChange:(v:string)=>void;label:string;swatches:[string,string][];placeholder?:string}){
 const v=value||'';const isVar=v.startsWith('var(');const {hex,alpha}=toHex(isVar?'#000000':v||placeholder||'#000000');const [text,setText]=useState(v);useEffect(()=>setText(v),[v]);
 return <div className="vs-color">
  <label className="vs-swatch-btn" style={{background:isVar?v:v||'transparent'}} title="Pick a colour"><input type="color" aria-label={label} value={hex} onChange={e=>onChange(rgba(e.target.value,alpha))}/></label>
  <input className="vs-text" aria-label={label+' value'} value={text} placeholder={placeholder||'none'} onChange={e=>setText(e.target.value)} onBlur={()=>{if(text!==v)onChange(text.trim())}} onKeyDown={e=>{if(e.key==='Enter')onChange(text.trim())}}/>
  <input type="range" className="vs-alpha" aria-label={label+' opacity'} min={0} max={100} value={Math.round(alpha*100)} disabled={!v||isVar} onChange={e=>onChange(rgba(hex,Number(e.target.value)/100))} title={'Opacity '+Math.round(alpha*100)+'%'}/>
  <div className="vs-swatches">{swatches.map(([name,c])=><button type="button" key={name} title={name} aria-label={'Use '+name} style={{background:c}} onClick={()=>onChange(c)}/>)}</div>
 </div>;
}

/* ---------- Linked boxes (spacing, corners, border widths) ---------- */
export function LinkedBox({label,keys,names,get,set,placeholderOf,units=['px','%','rem','em','auto'],layout='box'}:{label:string;keys:string[];names:string[];get:(k:string)=>string|undefined;set:(changes:Record<string,string>)=>void;placeholderOf:(k:string)=>string|undefined;units?:string[];layout?:'box'|'corners'}){
 const values=keys.map(get);const same=values.every(v=>v===values[0]);const [linked,setLinked]=useState(same&&!!values[0]);
 return <div className={'vs-linked vs-linked--'+layout}>
  <div className="vs-linked-head"><span>{label}</span><button type="button" className={'vs-link-btn'+(linked?' on':'')} aria-pressed={linked} title={linked?'Unlink: edit each side':'Link: same value on every side'} onClick={()=>setLinked(!linked)}>{linked?'Linked':'Link all'}</button></div>
  {linked?<UnitInput label={label+' (all)'} value={values[0]} placeholder={placeholderOf(keys[0])} units={units} onChange={v=>set(Object.fromEntries(keys.map(k=>[k,v])))}/>
  :<div className="vs-linked-grid">{keys.map((k,i)=><label key={k}><small>{names[i]}</small><UnitInput label={label+' '+names[i]} value={get(k)} placeholder={placeholderOf(k)} units={units} onChange={v=>set({[k]:v})}/></label>)}</div>}
 </div>;
}

/* ---------- Gradient editor ---------- */
export type Stop={color:string;pos:number};
export type Gradient={type:'linear'|'radial'|'conic';angle:number;shape:string;stops:Stop[]};
export function parseGradient(v:string):Gradient|null{
 const m=v.match(/^(linear|radial|conic)-gradient\((.*)\)$/);if(!m)return null;
 const parts:string[]=[];let depth=0,cur='';for(const ch of m[2]){if(ch==='('){depth++}if(ch===')'){depth--}if(ch===','&&depth===0){parts.push(cur.trim());cur='';continue}cur+=ch}if(cur.trim())parts.push(cur.trim());
 let angle=180,shape='circle at center';const first=parts[0]||'';
 if(m[1]==='linear'&&/deg$|^to /.test(first)){angle=first.endsWith('deg')?parseFloat(first):({'to right':90,'to left':270,'to top':0,'to bottom':180} as Record<string,number>)[first]??180;parts.shift()}
 else if(m[1]==='radial'&&/^(circle|ellipse)/.test(first)){shape=first;parts.shift()}
 else if(m[1]==='conic'&&/^from /.test(first)){angle=parseFloat(first.slice(5))||0;parts.shift()}
 const stops=parts.map((p,i)=>{const mm=p.match(/^(.*?)\s+(-?[\d.]+)%$/);return mm?{color:mm[1],pos:parseFloat(mm[2])}:{color:p,pos:Math.round(i*100/Math.max(1,parts.length-1))}});
 return stops.length>=2?{type:m[1] as Gradient['type'],angle,shape,stops}:null;
}
export function gradientCSS(g:Gradient){const stops=g.stops.map(s=>s.color+' '+Math.round(s.pos)+'%').join(', ');
 return g.type==='linear'?'linear-gradient('+Math.round(g.angle)+'deg, '+stops+')':g.type==='radial'?'radial-gradient('+g.shape+', '+stops+')':'conic-gradient(from '+Math.round(g.angle)+'deg, '+stops+')'}
export function GradientEditor({value,onChange,swatches}:{value:Gradient;onChange:(g:Gradient)=>void;swatches:[string,string][]}){
 const g=value;const upd=(p:Partial<Gradient>)=>onChange({...g,...p});
 return <div className="vs-gradient">
  <div className="vs-gradient-bar" style={{background:gradientCSS({...g,type:'linear',angle:90})}} aria-hidden>{g.stops.map((s,i)=><span key={i} style={{left:s.pos+'%',background:s.color}}/>)}</div>
  <Row label="Type"><Segmented label="Gradient type" value={g.type} onChange={t=>t&&upd({type:t as Gradient['type']})} options={[['linear','Linear'],['radial','Radial'],['conic','Conic']]}/></Row>
  {g.type!=='radial'?<Row label="Angle"><span className="vs-angle"><input type="range" min={0} max={360} value={g.angle} aria-label="Gradient angle" onChange={e=>upd({angle:Number(e.target.value)})}/><input type="number" min={0} max={360} value={g.angle} aria-label="Gradient angle in degrees" onChange={e=>upd({angle:Number(e.target.value)||0})}/>°</span></Row>
  :<Row label="Shape"><Select label="Radial shape" value={g.shape} onChange={v=>upd({shape:v||'circle at center'})} options={[['circle at center','Circle, centre'],['circle at top left','Circle, top left'],['circle at top right','Circle, top right'],['circle at bottom','Circle, bottom'],['ellipse at center','Ellipse, centre']]}/></Row>}
  {g.stops.map((s,i)=><div className="vs-stop" key={i}>
   <ColorInput label={'Stop '+(i+1)+' colour'} value={s.color} swatches={swatches.slice(0,6)} onChange={c=>upd({stops:g.stops.map((x,j)=>j===i?{...x,color:c||x.color}:x)})}/>
   <span className="vs-stop-pos"><input type="number" min={0} max={100} aria-label={'Stop '+(i+1)+' position'} value={Math.round(s.pos)} onChange={e=>upd({stops:g.stops.map((x,j)=>j===i?{...x,pos:Math.max(0,Math.min(100,Number(e.target.value)||0))}:x)})}/>%</span>
   <button type="button" className="vs-mini" disabled={g.stops.length<=2} aria-label={'Remove stop '+(i+1)} onClick={()=>upd({stops:g.stops.filter((_,j)=>j!==i)})}><I n="close" s={12}/></button>
  </div>)}
  <button type="button" className="vs-btn-ghost vs-small" disabled={g.stops.length>=8} onClick={()=>upd({stops:[...g.stops,{color:'#f26b10',pos:100}].sort((a,b)=>a.pos-b.pos)})}><I n="plus" s={12}/> Add colour stop</button>
 </div>;
}

/* ---------- Shadows ---------- */
export type Shadow={x:number;y:number;blur:number;spread:number;color:string;inset:boolean};
export function parseShadows(v:string):Shadow[]{
 if(!v||v==='none')return [];const parts:string[]=[];let depth=0,cur='';for(const ch of v){if(ch==='(')depth++;if(ch===')')depth--;if(ch===','&&depth===0){parts.push(cur);cur='';continue}cur+=ch}parts.push(cur);
 return parts.map(p=>{const inset=/\binset\b/.test(p);const color=(p.match(/(rgba?\([^)]*\)|#[0-9a-f]{3,8}|var\([^)]*\))/i)||['rgba(0, 0, 0, 0.15)'])[0];const nums=p.replace(color,'').replace('inset','').trim().split(/\s+/).map(x=>parseFloat(x)||0);
  return {x:nums[0]||0,y:nums[1]||0,blur:nums[2]||0,spread:nums[3]||0,color,inset}});
}
export const shadowCSS=(list:Shadow[])=>list.length?list.map(s=>(s.inset?'inset ':'')+s.x+'px '+s.y+'px '+s.blur+'px '+s.spread+'px '+s.color).join(', '):'';
export function ShadowEditor({value,onChange,swatches,label='Shadow'}:{value:string;onChange:(v:string)=>void;swatches:[string,string][];label?:string}){
 const list=parseShadows(value);const set=(l:Shadow[])=>onChange(shadowCSS(l));
 return <div className="vs-shadows">{list.map((s,i)=><div key={i} className="vs-shadow">
  <div className="vs-shadow-nums">{(['x','y','blur','spread'] as const).map(k=><label key={k}><small>{k==='x'?'X':k==='y'?'Y':k==='blur'?'Blur':'Spread'}</small><input type="number" aria-label={label+' '+(i+1)+' '+k} value={s[k]} onChange={e=>set(list.map((x,j)=>j===i?{...x,[k]:Number(e.target.value)||0}:x))}/></label>)}</div>
  <ColorInput label={label+' '+(i+1)+' colour'} value={s.color} swatches={swatches.slice(0,5)} onChange={c=>set(list.map((x,j)=>j===i?{...x,color:c||x.color}:x))}/>
  <div className="vs-shadow-foot"><label className="vs-check"><input type="checkbox" checked={s.inset} onChange={e=>set(list.map((x,j)=>j===i?{...x,inset:e.target.checked}:x))}/> Inside (inset)</label><button type="button" className="vs-mini" aria-label={'Remove '+label.toLowerCase()+' '+(i+1)} onClick={()=>set(list.filter((_,j)=>j!==i))}><I n="close" s={12}/></button></div>
 </div>)}<button type="button" className="vs-btn-ghost vs-small" onClick={()=>set([...list,{x:0,y:10,blur:30,spread:0,color:'rgba(7, 63, 52, 0.14)',inset:false}])}><I n="plus" s={12}/> Add {label.toLowerCase()}</button></div>;
}

/* ---------- Section ---------- */
export function Group({title,children,open:initial=false,badge}:{title:string;children:ReactNode;open?:boolean;badge?:number}){
 const [open,setOpen]=useState(initial);
 return <section className={'vs-group'+(open?' open':'')}><h3><button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}><span>{title}</span>{badge?<i title={badge+' values set'}>{badge}</i>:null}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 9l6 6 6-6"/></svg></button></h3>{open&&<div className="vs-group-body">{children}</div>}</section>;
}
