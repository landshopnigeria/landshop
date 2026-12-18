'use client';
/**
 * Quick finder (Ctrl+K): type a few letters to open any page, add any block or ready-made section,
 * jump to a layer, or run an editor action, without hunting through panels.
 */
import {useEffect,useMemo,useRef,useState} from 'react';
import I from './StudioIcon';

export type Command={id:string;label:string;group:string;hint?:string;keys?:string;icon?:string;run:()=>void};

/** Every typed word must appear in the label, group or hint; earlier and whole-word matches rank higher. */
export function rankCommands(list:Command[],q:string):Command[]{
 const words=q.toLowerCase().split(/\s+/).filter(Boolean);if(!words.length)return list;
 const scored:[number,Command][]=[];
 for(const c of list){const label=c.label.toLowerCase();const hay=(label+' '+c.group+' '+(c.hint||'')).toLowerCase();
  if(!words.every(w=>hay.includes(w)))continue;
  let s=0;for(const w of words){const i=label.indexOf(w);s+=i<0?40:i===0?0:/\W/.test(label[i-1])?5:15}
  scored.push([s,c])}
 return scored.sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
}

export default function CommandPalette({commands,onClose}:{commands:Command[];onClose:()=>void}){
 const [q,setQ]=useState('');const [i,setI]=useState(0);
 const list=useMemo(()=>rankCommands(commands,q).slice(0,60),[commands,q]);
 const listRef=useRef<HTMLUListElement>(null);
 useEffect(()=>{setI(0)},[q]);
 useEffect(()=>{listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({block:'nearest'})},[i]);
 const run=(c:Command|undefined)=>{if(!c)return;onClose();window.setTimeout(c.run,0)};
 return <div className="vs-modal vs-cmdk-wrap" role="dialog" aria-modal="true" aria-label="Quick finder" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="vs-cmdk">
   <div className="vs-cmdk-input"><I n="search" s={16}/>
    <input autoFocus value={q} placeholder="Open a page, add a block, find a layer or run an action…" aria-label="Search the editor" role="combobox" aria-expanded="true" aria-controls="vs-cmdk-list"
     aria-activedescendant={list[i]?'vs-cmd-'+list[i].id:undefined}
     onChange={e=>setQ(e.target.value)}
     onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setI(x=>Math.min(list.length-1,x+1))}else if(e.key==='ArrowUp'){e.preventDefault();setI(x=>Math.max(0,x-1))}
      else if(e.key==='Enter'){e.preventDefault();run(list[i])}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}}}/>
    <kbd>Esc</kbd></div>
   <ul className="vs-cmdk-list" id="vs-cmdk-list" role="listbox" ref={listRef}>
    {list.length?list.map((c,n)=>{const head=n===0||list[n-1].group!==c.group;
     return <li key={c.id} role="presentation">{head&&!q&&<div className="vs-cmdk-group">{c.group}</div>}
      <button type="button" role="option" id={'vs-cmd-'+c.id} aria-selected={n===i} onMouseMove={()=>setI(n)} onClick={()=>run(c)}>
       <I n={c.icon||'grid'} s={15}/><span>{c.label}</span>{c.hint&&<small>{c.hint}</small>}{c.keys&&<kbd>{c.keys}</kbd>}{q&&<em>{c.group}</em>}
      </button></li>}):<li className="vs-cmdk-empty">Nothing matches “{q}”.</li>}
   </ul>
  </div>
 </div>;
}

export const shortcutList:[string,string][]=[
 ['Ctrl+K','Quick finder: open pages, add blocks, run actions'],
 ['Ctrl+S','Save now (the editor also saves by itself)'],
 ['Ctrl+Z / Ctrl+Shift+Z','Undo / redo'],
 ['Ctrl+C / Ctrl+V','Copy / paste a block (works across pages)'],
 ['Ctrl+Alt+C / Ctrl+Alt+V','Copy / paste a block’s style'],
 ['Ctrl+D','Duplicate the selected block'],
 ['Ctrl+G / Ctrl+Shift+G','Group / ungroup'],
 ['Alt+↑ / Alt+↓','Move the selected block up / down'],
 ['↑ / ↓','Select the previous / next block'],
 ['Enter / Esc','Select inside / select the parent'],
 ['Delete','Delete the selected block'],
 ['Ctrl+F','Find and replace text on this page'],
 ['Ctrl+P','Preview on / off'],
 ['Ctrl+Shift+P','Publish'],
 ['1 2 3 4','Desktop, laptop, tablet, phone'],
 ['?','Show these shortcuts'],
];
export function ShortcutsDialog({onClose}:{onClose:()=>void}){
 return <div className="vs-modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}} onKeyDown={e=>{if(e.key==='Escape')onClose()}}>
  <div className="vs-modal-card"><h2>Keyboard shortcuts</h2><p className="vs-muted vs-small">On a Mac use ⌘ instead of Ctrl.</p>
   <dl className="vs-keys">{shortcutList.map(([k,d])=><div key={k}><dt>{k.split(' ').map((p,n)=>/^[/]$/.test(p)?<span key={n}> / </span>:<kbd key={n}>{p}</kbd>)}</dt><dd>{d}</dd></div>)}</dl>
   <div className="vs-modal-actions"><button type="button" className="vs-btn vs-btn--primary" autoFocus onClick={onClose}>Done</button></div></div>
 </div>;
}
