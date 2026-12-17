'use client';
/** Layer tree with drag and drop (dnd-kit): nest by dragging right, un-nest by dragging left. */
import {useMemo,useState} from 'react';
import {DndContext,PointerSensor,KeyboardSensor,useSensor,useSensors,closestCenter,DragOverlay,type DragEndEvent,type DragMoveEvent,type DragStartEvent} from '@dnd-kit/core';
import {SortableContext,useSortable,verticalListSortingStrategy,arrayMove,sortableKeyboardCoordinates} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {blockMap,findNode,removeNode,insertNode,canContain,type StudioNode} from '../../../../../packages/shared/studio/schema';
import type {Breakpoint} from '../../../../../packages/shared/studio/styles';
import I from './StudioIcon';

type Flat={id:string;parentId:string|null;depth:number;node:StudioNode;hasKids:boolean};
const INDENT=14;
function flatten(nodes:StudioNode[],collapsed:Set<string>,skip?:string,parentId:string|null=null,depth=0,out:Flat[]=[]){
 for(const n of nodes){if(n.id===skip)continue;const isC=!!blockMap[n.type]?.container;out.push({id:n.id,parentId,depth,node:n,hasKids:isC&&!!n.children?.length});
  if(isC&&n.children&&!collapsed.has(n.id))flatten(n.children,collapsed,skip,n.id,depth+1,out)}
 return out;
}
export function projectDrop(items:Flat[],activeId:string,overId:string,offsetX:number,tree:StudioNode[]):{parentId:string|null;index:number}|null{
 const ai=items.findIndex(i=>i.id===activeId),oi=items.findIndex(i=>i.id===overId);if(ai<0||oi<0)return null;
 const moved=arrayMove(items,ai,oi);const active=items[ai];const prev=moved[oi-1],next=moved[oi+1];
 const projected=active.depth+Math.round(offsetX/INDENT);
 const maxDepth=prev?(blockMap[prev.node.type]?.container?prev.depth+1:prev.depth):0;const minDepth=next?next.depth:0;
 let depth=Math.max(minDepth,Math.min(maxDepth,projected));
 const parentAt=(d:number):string|null=>{if(d===0||!prev)return null;if(d===prev.depth)return prev.parentId;if(d>prev.depth)return prev.id;const anc=moved.slice(0,oi).reverse().find(i=>i.depth===d);return anc?anc.parentId:null};
 let parentId=parentAt(depth);
 // If the projected parent cannot hold this block (e.g. columns only take columns), step outwards.
 const node=findNode(tree,activeId)!;
 while(!canContain(parentId?findNode(tree,parentId):null,node)&&depth>0){depth--;parentId=parentAt(depth)}
 if(!canContain(parentId?findNode(tree,parentId):null,node))return null;
 const index=moved.slice(0,oi).filter(i=>i.parentId===parentId&&i.id!==activeId).length;
 return {parentId,index};
}
export function applyDrop(tree:StudioNode[],id:string,drop:{parentId:string|null;index:number}){const node=findNode(tree,id);if(!node)return tree;return insertNode(removeNode(tree,id),drop.parentId,drop.index,node)}

type Props={tree:StudioNode[];selected:string|null;bp:Breakpoint;onSelect:(id:string)=>void;onTree:(t:StudioNode[],label:string)=>void;
 onToggleHidden:(id:string)=>void;onToggleLock:(id:string)=>void;onRename:(id:string,name:string)=>void;onDuplicate:(id:string)=>void;onDelete:(id:string)=>void;onGroup:(id:string)=>void;onUngroup:(id:string)=>void;canEdit:boolean};
export default function Layers(p:Props){
 const [collapsed,setCollapsed]=useState<Set<string>>(new Set());const [active,setActive]=useState<string|null>(null);const [offset,setOffset]=useState(0);const [editing,setEditing]=useState<string|null>(null);
 const items=useMemo(()=>{const all=flatten(p.tree,collapsed);if(!active)return all;const hide=new Set<string>();const a=findNode(p.tree,active);const walk=(n:StudioNode)=>n.children?.forEach(c=>{hide.add(c.id);walk(c)});if(a)walk(a);return all.filter(i=>!hide.has(i.id))},[p.tree,collapsed,active]);
 const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:4}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
 const end=(e:DragEndEvent)=>{setActive(null);setOffset(0);if(!e.over)return;const drop=projectDrop(items,String(e.active.id),String(e.over.id),e.delta.x,p.tree);if(drop)p.onTree(applyDrop(p.tree,String(e.active.id),drop),'Move layer')};
 if(!p.tree.length)return <p className="vs-muted vs-pad-12">No layers yet. Drag a block from Add onto the canvas.</p>;
 return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={(e:DragStartEvent)=>setActive(String(e.active.id))} onDragMove={(e:DragMoveEvent)=>setOffset(e.delta.x)} onDragEnd={end} onDragCancel={()=>{setActive(null);setOffset(0)}}>
  <SortableContext items={items.map(i=>i.id)} strategy={verticalListSortingStrategy}>
   <ul className="vs-layers" role="tree" aria-label="Layers">{items.map(i=><LayerRow key={i.id} item={i} {...p} active={active===i.id} offset={active===i.id?offset:0} collapsed={collapsed.has(i.id)} editing={editing===i.id} setEditing={setEditing}
    toggle={()=>setCollapsed(s=>{const n=new Set(s);if(n.has(i.id))n.delete(i.id);else n.add(i.id);return n})}/>)}</ul>
  </SortableContext>
  <DragOverlay>{active?<div className="vs-layer-ghost">{findNode(p.tree,active)?.name||blockMap[findNode(p.tree,active)?.type||'']?.label}</div>:null}</DragOverlay>
 </DndContext>;
}
function LayerRow({item,selected,bp,onSelect,onToggleHidden,onToggleLock,onRename,onDuplicate,onDelete,onGroup,onUngroup,canEdit,active,offset,collapsed,toggle,editing,setEditing}:Props&{item:Flat;active:boolean;offset:number;collapsed:boolean;toggle:()=>void;editing:boolean;setEditing:(id:string|null)=>void}){
 const {attributes,listeners,setNodeRef,transform,transition}=useSortable({id:item.id,disabled:!canEdit||item.node.locked});
 const n=item.node;const def=blockMap[n.type];const hidden=!!n.hidden?.[bp];
 return <li ref={setNodeRef} role="treeitem" aria-selected={selected===n.id} aria-level={item.depth+1} aria-expanded={item.hasKids?!collapsed:undefined}
  className={'vs-layer'+(selected===n.id?' on':'')+(active?' dragging':'')+(hidden?' is-hidden':'')+(n.locked?' is-locked':'')}
  style={{transform:CSS.Translate.toString(transform),transition,paddingLeft:8+item.depth*INDENT+(active?Math.round(offset/INDENT)*INDENT:0)}}>
  <button type="button" className="vs-twisty" aria-label={collapsed?'Expand':'Collapse'} disabled={!item.hasKids} onClick={toggle}>{item.hasKids?<I n={collapsed?'chevronRight':'chevronLeft'} s={12}/>:null}</button>
  <span className="vs-layer-grip" {...attributes} {...listeners} aria-label={'Drag '+(n.name||def?.label)} title="Drag to move (right = inside, left = outside)"><I n="grip" s={14}/></span>
  {editing?<input className="vs-layer-name" autoFocus defaultValue={n.name||def?.label} aria-label="Layer name" onBlur={e=>{onRename(n.id,e.target.value.trim());setEditing(null)}} onKeyDown={e=>{if(e.key==='Enter')(e.target as HTMLInputElement).blur();if(e.key==='Escape')setEditing(null)}}/>
  :<button type="button" className="vs-layer-label" onClick={()=>onSelect(n.id)} onDoubleClick={()=>canEdit&&setEditing(n.id)} title="Click to select, double-click to rename"><small>{def?.label}</small><span>{n.name||labelOf(n)}</span></button>}
  <span className="vs-layer-actions">
   <button type="button" title={hidden?'Show on this screen size':'Hide on this screen size'} aria-label={hidden?'Show':'Hide'} aria-pressed={hidden} disabled={!canEdit} onClick={()=>onToggleHidden(n.id)}><I n={hidden?'eyeOff':'eye'} s={14}/></button>
   <button type="button" title={n.locked?'Unlock':'Lock'} aria-label={n.locked?'Unlock':'Lock'} aria-pressed={!!n.locked} disabled={!canEdit} onClick={()=>onToggleLock(n.id)}><I n={n.locked?'lock':'unlock'} s={14}/></button>
   <details className="vs-more"><summary aria-label="More actions" title="More actions"><I n="more" s={14}/></summary><div>
    <button type="button" disabled={!canEdit} onClick={()=>onDuplicate(n.id)}>Duplicate</button>
    <button type="button" disabled={!canEdit} onClick={()=>setEditing(n.id)}>Rename</button>
    <button type="button" disabled={!canEdit||n.type==='column'} onClick={()=>onGroup(n.id)}>Group in a container</button>
    <button type="button" disabled={!canEdit||!['container','section'].includes(n.type)} onClick={()=>onUngroup(n.id)}>Ungroup</button>
    <button type="button" className="danger" disabled={!canEdit||n.locked} onClick={()=>onDelete(n.id)}>Delete</button>
   </div></details>
  </span>
 </li>;
}
function labelOf(n:StudioNode){const t=n.props.text||n.props.title||n.props.label||n.props.alt;return typeof t==='string'&&t?t.slice(0,40):''}
