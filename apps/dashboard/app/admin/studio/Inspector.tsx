'use client';
/**
 * Right panel. Content (the block's own fields), Style (15 groups) and Interactions.
 * Style values are written to the chosen screen size and state only; empty fields show the
 * inherited value (from larger screens, or from the Default state) in grey.
 */
import {useMemo,useState,type ReactNode} from 'react';
import {blockMap,iconNames,type Field,type StudioNode} from '../../../../../packages/shared/studio/schema';
import {breakpoints,breakpointLabels,states,stateLabels,fontFamilies,animationPresets,easings,defaultAnimation,styleGroups,safeStyleValue,cleanAnimation,
 type Breakpoint,type StyleState,type StyleMap,type AnimationSpec,type Tokens} from '../../../../../packages/shared/studio/styles';
import type {RichDoc} from '../../../../../packages/shared/studio/richtext';
import {Row,UnitInput,TextInput,Select,Segmented,ColorInput,LinkedBox,GradientEditor,parseGradient,gradientCSS,ShadowEditor,Group,type Gradient} from './controls';
import I from './StudioIcon';
import RichTextField from './RichTextField';

type Props={node:StudioNode;bp:Breakpoint;state:StyleState;setBp:(b:Breakpoint)=>void;setState:(s:StyleState)=>void;tokens:Tokens;origin:string;
 onChange:(n:StudioNode)=>void;pickMedia:(cb:(url:string,alt?:string)=>void,kind?:'image'|'video')=>void;onPreviewAnimation:()=>void;canEdit:boolean};

const chain=(bp:Breakpoint)=>breakpoints.slice(0,breakpoints.indexOf(bp)+1).reverse();
export function inheritedValue(style:StyleMap|undefined,bp:Breakpoint,state:StyleState,prop:string){
 for(const b of chain(bp)){const v=style?.[b]?.[state]?.[prop];if(v)return v}
 if(state!=='default')for(const b of chain(bp)){const v=style?.[b]?.default?.[prop];if(v)return v}
 return undefined;
}
const SIDES=['top','right','bottom','left'];const SIDE_NAMES=['Top','Right','Bottom','Left'];
const CORNERS=['top-left','top-right','bottom-right','bottom-left'];const CORNER_NAMES=['Top left','Top right','Bottom right','Bottom left'];
const BLENDS:[string,string][]=['normal','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','soft-light','hard-light','difference','luminosity'].map(x=>[x,x]);

/* Background layers are kept in one background-image value: overlay, gradient, image (top to bottom). */
type Bg={overlay:string;gradient:string;image:string};
function splitLayers(v:string){const out:string[]=[];let d=0,cur='';for(const ch of v){if(ch==='(')d++;if(ch===')')d--;if(ch===','&&d===0){out.push(cur.trim());cur='';continue}cur+=ch}if(cur.trim())out.push(cur.trim());return out}
function parseBg(v:string):Bg{const bg:Bg={overlay:'',gradient:'',image:''};for(const l of splitLayers(v||'')){if(l.startsWith('url('))bg.image=l;else{const g=parseGradient(l);if(g&&g.stops.length===2&&g.stops[0].color===g.stops[1].color&&!bg.overlay&&bg.image===''&&splitLayers(v).some(x=>x.startsWith('url(')))bg.overlay=g.stops[0].color;else if(!bg.gradient)bg.gradient=l}}return bg}
const bgCSS=(b:Bg)=>[b.overlay?'linear-gradient('+b.overlay+', '+b.overlay+')':'',b.gradient,b.image].filter(Boolean).join(', ');
const urlOf=(l:string)=>(l.match(/^url\((["']?)(.*)\1\)$/)||['','',''])[2];

export default function Inspector({node,bp,state,setBp,setState,tokens,origin,onChange,pickMedia,onPreviewAnimation,canEdit}:Props){
 const [tab,setTab]=useState<'content'|'style'|'interactions'>('style');
 const def=blockMap[node.type];
 const swatches=useMemo<[string,string][]>(()=>Object.entries(tokens.colors).map(([k,v])=>[k,v]),[tokens]);
 const get=(p:string)=>node.style?.[bp]?.[state]?.[p];
 const ph=(p:string)=>{const own=get(p);if(own)return undefined;return inheritedValue(node.style,bp,state,p)};
 const setMany=(changes:Record<string,string>)=>{
  const style:StyleMap=JSON.parse(JSON.stringify(node.style||{}));const cur={...(style[bp]?.[state]||{})};
  for(const [k,v] of Object.entries(changes)){if(!v)delete cur[k];else if(safeStyleValue(k,v))cur[k]=v}
  style[bp]={...style[bp],[state]:cur};if(!Object.keys(cur).length)delete style[bp]![state];if(style[bp]&&!Object.keys(style[bp]!).length)delete style[bp];
  onChange({...node,style});
 };
 const set=(p:string)=>(v:string)=>setMany({[p]:v});
 const count=(group:string)=>styleGroups[group].filter(p=>get(p)).length;
 const U=(p:string,label:string,units?:string[])=><Row label={label}><UnitInput label={label} value={get(p)} placeholder={ph(p)} onChange={set(p)} units={units}/></Row>;
 const C=(p:string,label:string)=><Row label={label}><ColorInput label={label} value={get(p)} placeholder={ph(p)} swatches={swatches} onChange={set(p)}/></Row>;
 const bg=parseBg(get('background-image')||'');const setBg=(b:Partial<Bg>)=>set('background-image')(bgCSS({...bg,...b}));
 const grad=bg.gradient?parseGradient(bg.gradient):null;
 const textGrad=get('-ls-text-gradient')?parseGradient(get('-ls-text-gradient')!):null;
 const newGrad:Gradient={type:'linear',angle:135,shape:'circle at center',stops:[{color:tokens.colors.deep,pos:0},{color:tokens.colors.primary,pos:100}]};
 const anim=node.animation||null;const setAnim=(a:Partial<AnimationSpec>|null)=>onChange({...node,animation:a?cleanAnimation({...(anim||defaultAnimation),...a}):null});

 const fieldsView=def?.fields.length?<div className="vs-fields">{def.fields.map(f=><FieldView key={f.key} f={f} value={node.props[f.key]} onChange={v=>onChange({...node,props:{...node.props,[f.key]:v}})} pickMedia={pickMedia} origin={origin}/>)}</div>:<p className="vs-muted">This block has no content fields. Use Style to design it.</p>;

 return <div className="vs-inspector" aria-label="Inspector">
  <div className="vs-insp-head">
   <div><small>{def?.category}</small><input className="vs-name" aria-label="Layer name" value={node.name||''} placeholder={def?.label} onChange={e=>onChange({...node,name:e.target.value.slice(0,80)||undefined})} disabled={!canEdit}/></div>
   {node.locked&&<span className="vs-pill" title="Unlock it in Layers to edit">Locked</span>}
  </div>
  <div className="vs-tabs" role="tablist">{(['content','style','interactions'] as const).map(t=><button key={t} role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t==='content'?'Content':t==='style'?'Style':'Interactions'}</button>)}</div>
  <fieldset disabled={!canEdit||node.locked} className="vs-fieldset">
  {tab!=='content'&&<div className="vs-context">
   <div className="vs-seg vs-seg--full" role="group" aria-label="Screen size this applies to">{breakpoints.map(b=><button key={b} type="button" aria-pressed={bp===b} onClick={()=>setBp(b)} title={b==='desktop'?'All screens (base)':'Only '+breakpointLabels[b].toLowerCase()+' and smaller'}>{breakpointLabels[b]}</button>)}</div>
   {tab==='style'&&<Select label="State" value={state} onChange={v=>setState((v||'default') as StyleState)} options={states.map(s=>[s,stateLabels[s]])} placeholder="Default"/>}
   <p className="vs-hint">{bp==='desktop'?'Changes apply to every screen size unless a smaller screen overrides them.':'Changes apply to '+breakpointLabels[bp].toLowerCase()+' and smaller only. Desktop stays as it is.'}{state!=='default'?' State: '+stateLabels[state]+'.':''}</p>
   {tab==='style'&&(()=>{const own=Object.keys(node.style?.[bp]?.[state]||{}).length;const smaller=breakpoints.slice(breakpoints.indexOf(bp)+1).filter(b=>Object.keys(node.style?.[b]?.[state]||{}).length);
    if(!own&&!smaller.length)return null;
    return <div className="vs-row-gap vs-small">
     {own>0&&bp!=='desktop'&&<button type="button" className="vs-btn-ghost vs-small" onClick={()=>{const st:StyleMap=JSON.parse(JSON.stringify(node.style||{}));if(st[bp])delete st[bp]![state];if(st[bp]&&!Object.keys(st[bp]!).length)delete st[bp];onChange({...node,style:st})}} title={'Remove the '+own+' change(s) made only for '+breakpointLabels[bp].toLowerCase()}>Reset {breakpointLabels[bp].toLowerCase()} ({own})</button>}
     {smaller.length>0&&<button type="button" className="vs-btn-ghost vs-small" onClick={()=>{const st:StyleMap=JSON.parse(JSON.stringify(node.style||{}));for(const b of smaller){delete st[b]![state];if(!Object.keys(st[b]!).length)delete st[b]}onChange({...node,style:st})}} title="Smaller screens then follow this screen exactly">Make smaller screens match</button>}
    </div>})()}
  </div>}
  {tab==='content'&&fieldsView}
  {tab==='style'&&<>
   <Group title="Layout" open badge={count('layout')}>
    <Row label="Display"><Segmented label="Display" value={get('display')} onChange={set('display')} options={[['block','Block'],['flex','Flex'],['grid','Grid'],['inline-block','Inline'],['none','Hide']]}/></Row>
    {(get('display')||ph('display'))==='flex'&&<>
     <Row label="Direction"><Segmented label="Direction" value={get('flex-direction')} onChange={set('flex-direction')} options={[['row','Row'],['column','Column'],['row-reverse','Row reversed'],['column-reverse','Column reversed']]}/></Row>
     <Row label="Wrap"><Segmented label="Wrap" value={get('flex-wrap')} onChange={set('flex-wrap')} options={[['nowrap','No'],['wrap','Wrap']]}/></Row>
    </>}
    {(get('display')||ph('display'))==='grid'&&<>
     <Row label="Columns"><Segmented label="Grid columns" value={get('grid-template-columns')} onChange={set('grid-template-columns')} options={[['repeat(2, minmax(0, 1fr))','2'],['repeat(3, minmax(0, 1fr))','3'],['repeat(4, minmax(0, 1fr))','4'],['2fr 1fr','2:1'],['1fr 2fr','1:2']]}/></Row>
     <Row label="Custom"><TextInput label="Grid columns (custom)" value={get('grid-template-columns')} placeholder={ph('grid-template-columns')||'1fr 1fr'} onChange={set('grid-template-columns')}/></Row>
     <Row label="Rows"><TextInput label="Grid rows" value={get('grid-template-rows')} placeholder={ph('grid-template-rows')||'auto'} onChange={set('grid-template-rows')}/></Row>
    </>}
    <Row label="Align"><Segmented label="Align items" value={get('align-items')} onChange={set('align-items')} options={[['flex-start','Start'],['center','Centre'],['flex-end','End'],['stretch','Stretch']]}/></Row>
    <Row label="Justify"><Segmented label="Justify content" value={get('justify-content')} onChange={set('justify-content')} options={[['flex-start','Start'],['center','Centre'],['flex-end','End'],['space-between','Between'],['space-around','Around']]}/></Row>
    {U('row-gap','Row gap')}{U('column-gap','Column gap')}
    <Row label="Self"><Segmented label="Align self" value={get('align-self')} onChange={set('align-self')} options={[['flex-start','Start'],['center','Centre'],['flex-end','End'],['stretch','Stretch']]}/></Row>
    <Row label="Span"><TextInput label="Grid column span" value={get('grid-column')} placeholder={ph('grid-column')||'span 1'} onChange={set('grid-column')} list={['span 1','span 2','span 3','1 / -1']}/></Row>
    {U('flex-basis','Basis')}<Row label="Grow"><TextInput label="Flex grow" value={get('flex-grow')} placeholder={ph('flex-grow')||'0'} onChange={set('flex-grow')}/></Row>
   </Group>
   <Group title="Size and dimensions" badge={count('size')}>
    {U('width','Width')}{U('height','Height')}{U('min-width','Min width')}{U('max-width','Max width')}{U('min-height','Min height')}{U('max-height','Max height')}
    <Row label="Ratio"><Segmented label="Aspect ratio" value={get('aspect-ratio')} onChange={set('aspect-ratio')} options={[['1 / 1','1:1'],['4 / 3','4:3'],['16 / 9','16:9'],['3 / 4','3:4']]}/></Row>
    <Row label="Overflow"><Segmented label="Overflow" value={get('overflow')} onChange={set('overflow')} options={[['visible','Show'],['hidden','Clip'],['auto','Scroll']]}/></Row>
    {['image','video'].includes(node.type)&&<Row label="Image fit"><Segmented label="Object fit" value={get('object-fit')} onChange={set('object-fit')} options={[['cover','Fill'],['contain','Fit'],['fill','Stretch']]}/></Row>}
   </Group>
   <Group title="Spacing" badge={count('spacing')}>
    <LinkedBox label="Margin (outside)" keys={SIDES.map(s=>'margin-'+s)} names={SIDE_NAMES} get={get} set={setMany} placeholderOf={ph}/>
    <LinkedBox label="Padding (inside)" keys={SIDES.map(s=>'padding-'+s)} names={SIDE_NAMES} get={get} set={setMany} placeholderOf={ph} units={['px','%','rem','em']}/>
   </Group>
   <Group title="Typography" badge={count('typography')}>
    <Row label="Font"><Select label="Font family" value={get('font-family')} onChange={set('font-family')} options={[['var(--ls-font-heading)','Heading font (design system)'],['var(--ls-font-body)','Body font (design system)'],...fontFamilies.map(([n,v])=>[v,n] as [string,string])]} placeholder={ph('font-family')?'Inherited':'Default'}/></Row>
    {U('font-size','Size',['px','rem','em','vw'])}
    <Row label="Weight"><Select label="Font weight" value={get('font-weight')} onChange={set('font-weight')} options={[['300','Light 300'],['400','Regular 400'],['500','Medium 500'],['600','Semibold 600'],['700','Bold 700'],['800','Extra bold 800']]} placeholder={ph('font-weight')||'Default'}/></Row>
    {U('line-height','Line height',['','px','em','%'])}{U('letter-spacing','Letter spacing',['px','em'])}{U('word-spacing','Word spacing',['px','em'])}
    <Row label="Align"><Segmented label="Text align" value={get('text-align')} onChange={set('text-align')} options={[['left','Left'],['center','Centre'],['right','Right'],['justify','Justify']]}/></Row>
    <Row label="Case"><Segmented label="Text transform" value={get('text-transform')} onChange={set('text-transform')} options={[['none','Aa'],['uppercase','AA'],['lowercase','aa'],['capitalize','Ab']]}/></Row>
    <Row label="Decoration"><Segmented label="Text decoration" value={get('text-decoration-line')} onChange={set('text-decoration-line')} options={[['none','None'],['underline','Under'],['line-through','Strike'],['overline','Over']]}/></Row>
    <Row label="Style"><Segmented label="Font style" value={get('font-style')} onChange={set('font-style')} options={[['normal','Normal'],['italic','Italic']]}/></Row>
    {C('color','Colour')}
    <Row label="Wrapping"><Select label="Text wrapping" value={get('text-wrap')||get('white-space')} onChange={v=>setMany(v==='nowrap'?{'white-space':'nowrap','text-wrap':''}:{'text-wrap':v,'white-space':''})} options={[['wrap','Normal'],['balance','Balanced lines (headings)'],['pretty','No lonely last word'],['nowrap','Never wrap']]}/></Row>
    <div className="vs-sub"><span>Text shadow</span><ShadowEditor label="Text shadow" value={get('text-shadow')||''} swatches={swatches} onChange={v=>set('text-shadow')(v.replace(/ (-?\d+)px (#|rgba|var)/g,' $2').replace(/inset /g,''))}/></div>
    <div className="vs-sub"><span>Gradient text</span>{textGrad?<><GradientEditor value={textGrad} swatches={swatches} onChange={g=>set('-ls-text-gradient')(gradientCSS(g))}/><button type="button" className="vs-btn-ghost vs-small" onClick={()=>set('-ls-text-gradient')('')}>Remove gradient text</button></>:<button type="button" className="vs-btn-ghost vs-small" onClick={()=>set('-ls-text-gradient')(gradientCSS({...newGrad,angle:90,stops:[{color:'#ffffff',pos:0},{color:tokens.colors.primary,pos:100}]}))}><I n="plus" s={12}/> Add gradient text</button>}</div>
   </Group>
   <Group title="Background" badge={count('background')}>
    {C('background-color','Colour')}
    <div className="vs-sub"><span>Gradient</span>{grad?<><GradientEditor value={grad} swatches={swatches} onChange={g=>setBg({gradient:gradientCSS(g)})}/><button type="button" className="vs-btn-ghost vs-small" onClick={()=>setBg({gradient:''})}>Remove gradient</button></>:<button type="button" className="vs-btn-ghost vs-small" onClick={()=>setBg({gradient:gradientCSS(newGrad)})}><I n="plus" s={12}/> Add gradient</button>}</div>
    <div className="vs-sub"><span>Image</span>{bg.image?<div className="vs-bgimg"><img src={(urlOf(bg.image).startsWith('/')?origin:'')+urlOf(bg.image)} alt=""/><div><button type="button" className="vs-btn-ghost vs-small" onClick={()=>pickMedia(u=>setBg({image:'url("'+u+'")'}))}>Replace</button><button type="button" className="vs-btn-ghost vs-small" onClick={()=>setBg({image:'',overlay:''})}>Remove</button></div></div>:<button type="button" className="vs-btn-ghost vs-small" onClick={()=>pickMedia(u=>setBg({image:'url("'+u+'")'}))}>+ Choose background image</button>}
     {bg.image&&<>
      <Row label="Size"><Segmented label="Background size" value={get('background-size')} onChange={set('background-size')} options={[['cover','Cover'],['contain','Contain'],['auto','Actual'],['200% 200%','Wide']]}/></Row>
      <Row label="Position"><Select label="Background position" value={get('background-position')} onChange={set('background-position')} options={[['center','Centre'],['top','Top'],['bottom','Bottom'],['left','Left'],['right','Right'],['top left','Top left'],['bottom right','Bottom right']]}/></Row>
      <Row label="Repeat"><Segmented label="Background repeat" value={get('background-repeat')} onChange={set('background-repeat')} options={[['no-repeat','No'],['repeat','Tile'],['repeat-x','Across'],['repeat-y','Down']]}/></Row>
      <Row label="Scroll"><Segmented label="Background attachment" value={get('background-attachment')} onChange={set('background-attachment')} options={[['scroll','Moves'],['fixed','Fixed (parallax)']]}/></Row>
      <Row label="Overlay"><ColorInput label="Image overlay colour" value={bg.overlay} swatches={[['Dark green 50%','rgba(7, 63, 52, 0.5)'],['Black 40%','rgba(0, 0, 0, 0.4)'],['White 60%','rgba(255, 255, 255, 0.6)'],['Orange 30%','rgba(242, 107, 16, 0.3)']]} onChange={c=>setBg({overlay:c})}/></Row>
     </>}
    </div>
    <Row label="Blend"><Select label="Background blend mode" value={get('background-blend-mode')} onChange={set('background-blend-mode')} options={BLENDS}/></Row>
    {node.type==='section'&&<p className="vs-hint">Video backgrounds: set “Background video” in Content.</p>}
   </Group>
   <Group title="Borders" badge={count('borders')}>
    <LinkedBox label="Width" keys={SIDES.map(s=>'border-'+s+'-width')} names={SIDE_NAMES} get={get} set={c=>{const extra:Record<string,string>={};for(const [k,v] of Object.entries(c)){const side=k.split('-')[1];if(v&&!get('border-'+side+'-style')&&!ph('border-'+side+'-style'))extra['border-'+side+'-style']='solid'}setMany({...c,...extra})}} placeholderOf={ph} units={['px','rem']}/>
    <Row label="Style (all)"><Segmented label="Border style for all sides" value={SIDES.every(s=>get('border-'+s+'-style')===get('border-top-style'))?get('border-top-style'):''} onChange={v=>setMany(Object.fromEntries(SIDES.map(s=>['border-'+s+'-style',v])))} options={[['solid','Solid'],['dashed','Dashed'],['dotted','Dotted'],['double','Double'],['none','None']]}/></Row>
    <Row label="Colour (all)"><ColorInput label="Border colour for all sides" value={SIDES.every(s=>get('border-'+s+'-color')===get('border-top-color'))?get('border-top-color'):''} swatches={swatches} onChange={v=>setMany(Object.fromEntries(SIDES.map(s=>['border-'+s+'-color',v])))}/></Row>
    <details className="vs-details"><summary>Each side separately</summary>{SIDES.map((s,i)=><div key={s} className="vs-side"><strong>{SIDE_NAMES[i]}</strong>
     <Row label="Style"><Select label={SIDE_NAMES[i]+' border style'} value={get('border-'+s+'-style')} onChange={set('border-'+s+'-style')} options={[['solid','Solid'],['dashed','Dashed'],['dotted','Dotted'],['double','Double'],['none','None']]}/></Row>
     <Row label="Colour"><ColorInput label={SIDE_NAMES[i]+' border colour'} value={get('border-'+s+'-color')} placeholder={ph('border-'+s+'-color')} swatches={swatches} onChange={set('border-'+s+'-color')}/></Row></div>)}</details>
   </Group>
   <Group title="Corner radius" badge={count('radius')}>
    <LinkedBox label="Corners" layout="corners" keys={CORNERS.map(c=>'border-'+c+'-radius')} names={CORNER_NAMES} get={get} set={setMany} placeholderOf={ph} units={['px','%','rem','em']}/>
    <div className="vs-radius-preview" aria-hidden style={Object.fromEntries(CORNERS.map(c=>[('border-'+c+'-radius').replace(/-([a-z])/g,(_,x)=>x.toUpperCase()),get('border-'+c+'-radius')||ph('border-'+c+'-radius')||'0']))}/>
    <Row label="Presets"><Segmented label="Radius presets" value="" onChange={v=>v&&setMany(Object.fromEntries(CORNERS.map(c=>['border-'+c+'-radius',v])))} options={Object.entries(tokens.radius).map(([k,v])=>[v,k] as [string,string])}/></Row>
   </Group>
   <Group title="Shadows" badge={count('shadows')}>
    <ShadowEditor value={get('box-shadow')||''} swatches={swatches} onChange={set('box-shadow')}/>
    <Row label="Presets"><Segmented label="Shadow presets" value="" onChange={v=>v&&set('box-shadow')(v)} options={Object.entries(tokens.shadows).map(([k,v])=>[v,k] as [string,string])}/></Row>
   </Group>
   <Group title="Effects" badge={count('effects')}>
    <Row label="Opacity"><span className="vs-angle"><input type="range" min={0} max={100} aria-label="Opacity" value={Math.round(Number(get('opacity')??ph('opacity')??1)*100)} onChange={e=>set('opacity')(String(Number(e.target.value)/100))}/>{Math.round(Number(get('opacity')??ph('opacity')??1)*100)}%</span></Row>
    <Row label="Rotate"><UnitInput label="Rotate" value={get('rotate')} placeholder={ph('rotate')} units={['deg']} onChange={set('rotate')}/></Row>
    <Row label="Scale"><TextInput label="Scale" value={get('scale')} placeholder={ph('scale')||'1'} onChange={set('scale')}/></Row>
    <Row label="Move"><TextInput label="Translate (x y)" value={get('translate')} placeholder={ph('translate')||'0px 0px'} onChange={set('translate')}/></Row>
    <Row label="Filter"><Select label="Filter" value={get('filter')} onChange={set('filter')} options={[['brightness(1.1)','Brighter'],['brightness(0.85)','Darker'],['contrast(1.2)','More contrast'],['saturate(1.3)','Richer colour'],['grayscale(1)','Black and white'],['sepia(0.5)','Warm'],['blur(2px)','Soft blur'],['drop-shadow(0 8px 16px rgba(0, 0, 0, 0.2))','Drop shadow']]}/></Row>
    <Row label="Glass"><Select label="Backdrop filter" value={get('backdrop-filter')} onChange={set('backdrop-filter')} options={[['blur(8px)','Light frosted glass'],['blur(16px)','Frosted glass'],['blur(24px) saturate(1.4)','Strong glass']]}/></Row>
    <Row label="Blend"><Select label="Blend with page" value={get('mix-blend-mode')} onChange={set('mix-blend-mode')} options={BLENDS}/></Row>
    <Row label="Cursor"><Segmented label="Cursor" value={get('cursor')} onChange={set('cursor')} options={[['pointer','Hand'],['default','Arrow'],['zoom-in','Zoom']]}/></Row>
   </Group>
   <Group title="Transitions" badge={count('transitions')}>
    <Row label="Preset"><Select label="Transition" value={get('transition')} onChange={set('transition')} options={[['all 0.3s ease','Smooth (all, 0.3 s)'],['transform 0.3s ease, box-shadow 0.3s ease','Lift and shadow'],['background-color 0.3s ease, color 0.3s ease','Colour change'],['opacity 0.6s ease','Slow fade'],['all 0.5s cubic-bezier(0.22, 1, 0.36, 1)','Springy (0.5 s)']]}/></Row>
    <Row label="Custom"><TextInput label="Transition (custom)" value={get('transition')} placeholder="all 0.3s ease" onChange={set('transition')}/></Row>
    <p className="vs-hint">Transitions make Hover, Focus and Active changes animate smoothly. Set them on Default.</p>
   </Group>
   <Group title="Position" badge={count('position')}>
    <Row label="Type"><Segmented label="Position" value={get('position')} onChange={set('position')} options={[['static','Normal'],['relative','Relative'],['absolute','Absolute'],['sticky','Sticky'],['fixed','Fixed']]}/></Row>
    {['top','right','bottom','left'].map(s=><span key={s}>{U(s,s[0].toUpperCase()+s.slice(1))}</span>)}
    <Row label="Layer (z)"><TextInput label="z-index" value={get('z-index')} placeholder={ph('z-index')||'auto'} onChange={set('z-index')}/></Row>
    {get('position')==='absolute'&&<p className="vs-hint">Absolute blocks are placed inside the nearest parent set to Relative.</p>}
   </Group>
   <Group title="Responsive">
    <p className="vs-hint">Hide this block on a screen size, or change its order there (lower numbers come first).</p>
    <div className="vs-hide-grid">{breakpoints.map(b=><label key={b} className="vs-check"><input type="checkbox" checked={!!node.hidden?.[b]} onChange={e=>{const h={...(node.hidden||{})};if(e.target.checked)h[b]=true;else delete h[b];onChange({...node,hidden:Object.keys(h).length?h:undefined})}}/> Hide on {breakpointLabels[b].toLowerCase()}</label>)}</div>
    <Row label="Order"><TextInput label="Order" value={get('order')} placeholder={ph('order')||'0'} onChange={set('order')}/></Row>
   </Group>
   <Group title="Advanced">
    <RawStyles get={get} set={setMany} ph={ph}/>
   </Group>
  </>}
  {tab==='interactions'&&<>
   <Group title="States" open>
    <p className="vs-hint">Pick a state, then change any style. Visitors see it when they hover, tab to, press or cannot use the element.</p>
    <div className="vs-state-grid">{states.map(s=>{const n=breakpoints.reduce((a,b)=>a+Object.keys(node.style?.[b]?.[s]||{}).length,0);return <button key={s} type="button" className={state===s?'on':''} onClick={()=>{setState(s);setTab('style')}}>{stateLabels[s]}{n?<i>{n}</i>:null}</button>})}</div>
    <Row label="Quick hover"><div className="vs-quick">
     <button type="button" className="vs-btn-ghost vs-small" onClick={()=>{const st:StyleMap=JSON.parse(JSON.stringify(node.style||{}));st.desktop={...st.desktop,hover:{...st.desktop?.hover,translate:'0px -4px'},default:{...st.desktop?.default,transition:'all 0.3s ease'}};onChange({...node,style:st})}}>Lift</button>
     <button type="button" className="vs-btn-ghost vs-small" onClick={()=>{const st:StyleMap=JSON.parse(JSON.stringify(node.style||{}));st.desktop={...st.desktop,hover:{...st.desktop?.hover,scale:'1.04'},default:{...st.desktop?.default,transition:'all 0.3s ease'}};onChange({...node,style:st})}}>Grow</button>
     <button type="button" className="vs-btn-ghost vs-small" onClick={()=>{const st:StyleMap=JSON.parse(JSON.stringify(node.style||{}));st.desktop={...st.desktop,hover:{...st.desktop?.hover,'background-color':tokens.colors.orange,color:'#ffffff'},default:{...st.desktop?.default,transition:'all 0.3s ease'}};onChange({...node,style:st})}}>Orange fill</button>
     <button type="button" className="vs-btn-ghost vs-small" onClick={()=>{const st:StyleMap=JSON.parse(JSON.stringify(node.style||{}));st.desktop={...st.desktop,hover:{...st.desktop?.hover,'box-shadow':tokens.shadows.lg},default:{...st.desktop?.default,transition:'all 0.3s ease'}};onChange({...node,style:st})}}>Shadow</button>
    </div></Row>
    <label className="vs-check"><input type="checkbox" checked={!!node.effects?.imageZoom} onChange={e=>onChange({...node,effects:{...node.effects,imageZoom:e.target.checked||undefined}})}/> Zoom images inside on hover</label>
    <label className="vs-check"><input type="checkbox" checked={!!node.effects?.hoverLift} onChange={e=>onChange({...node,effects:{...node.effects,hoverLift:e.target.checked||undefined}})}/> Lift with shadow on hover (card effect)</label>
    <label className="vs-check"><input type="checkbox" checked={!!node.effects?.underlineLinks} onChange={e=>onChange({...node,effects:{...node.effects,underlineLinks:e.target.checked||undefined}})}/> Underline links inside</label>
   </Group>
   <Group title="Animation" open>
    {!anim?<button type="button" className="vs-btn" onClick={()=>setAnim({...defaultAnimation})}><I n="plus" s={12}/> Add animation</button>:<>
     <Row label="Effect"><Select label="Animation preset" value={anim.preset} onChange={v=>v&&setAnim({preset:v})} options={Object.entries(animationPresets).map(([k,v])=>[k,v.label])}/></Row>
     <Row label="Starts"><Select label="Animation trigger" value={anim.trigger} onChange={v=>v&&setAnim({trigger:v as AnimationSpec['trigger']})} options={[['scroll','When scrolled into view (entrance)'],['load','When the page opens'],['hover','On hover'],['click','On click'],['scroll-linked','Moves with scrolling (parallax)']]}/></Row>
     <Row label="Duration"><span className="vs-angle"><input type="range" min={100} max={4000} step={50} aria-label="Duration" value={anim.duration} onChange={e=>setAnim({duration:Number(e.target.value)})}/>{(anim.duration/1000).toFixed(2)} s</span></Row>
     <Row label="Delay"><span className="vs-angle"><input type="range" min={0} max={3000} step={50} aria-label="Delay" value={anim.delay} onChange={e=>setAnim({delay:Number(e.target.value)})}/>{(anim.delay/1000).toFixed(2)} s</span></Row>
     <Row label="Easing"><Select label="Easing" value={anim.easing} onChange={v=>v&&setAnim({easing:v})} options={easings.map(e=>[e,e.startsWith('cubic')?(e.includes('1.56')?'Springy overshoot':'Smooth out (expo)'):e])}/></Row>
     <Row label="Repeat"><Select label="Iterations" value={anim.iterations} onChange={v=>v&&setAnim({iterations:v})} options={[['1','Once'],['2','Twice'],['3','3 times'],['infinite','Forever']]}/></Row>
     <Row label="Direction"><Segmented label="Direction" value={anim.direction} onChange={v=>v&&setAnim({direction:v as AnimationSpec['direction']})} options={[['normal','Normal'],['reverse','Reverse'],['alternate','Back and forth']]}/></Row>
     <div className="vs-quick"><button type="button" className="vs-btn" onClick={onPreviewAnimation}><I n="play" s={13}/> Preview animation</button><button type="button" className="vs-btn-ghost vs-small" onClick={()=>setAnim(null)}>Remove</button></div>
     <p className="vs-hint">Visitors who ask their device for less motion see the finished state without movement.</p>
    </>}
   </Group>
  </>}
  </fieldset>
 </div>;
}

/** Every allowed property as a plain table, for anything the groups above do not cover. */
function RawStyles({get,set,ph}:{get:(p:string)=>string|undefined;set:(c:Record<string,string>)=>void;ph:(p:string)=>string|undefined}){
 const [prop,setProp]=useState('');const [val,setVal]=useState('');const [err,setErr]=useState('');
 const all=Object.values(styleGroups).flat();const used=all.filter(p=>get(p));
 return <div className="vs-raw">
  {used.length?<table><tbody>{used.map(p=><tr key={p}><th>{p}</th><td><TextInput label={p} value={get(p)} onChange={v=>set({[p]:v})}/></td><td><button type="button" className="vs-mini" aria-label={'Clear '+p} onClick={()=>set({[p]:''})}><I n="close" s={12}/></button></td></tr>)}</tbody></table>:<p className="vs-muted">No values on this screen size and state.</p>}
  <div className="vs-raw-add"><TextInput label="Property" value={prop} list={all} placeholder="property" onChange={setProp}/><TextInput label="Value" value={val} placeholder={prop?ph(prop)||'value':'value'} onChange={setVal}/>
   <button type="button" className="vs-btn-ghost vs-small" onClick={()=>{if(!all.includes(prop)){setErr('Choose a property from the list.');return}if(!safeStyleValue(prop,val)){setErr('That value is not allowed. Use plain values such as 12px, #f26b10 or center.');return}set({[prop]:val});setProp('');setVal('');setErr('')}}>Add</button></div>
  {err&&<p className="vs-error" role="alert">{err}</p>}
 </div>;
}

/* ---------- Content fields ---------- */
function FieldView({f,value,onChange,pickMedia,origin}:{f:Field;value:unknown;onChange:(v:unknown)=>void;pickMedia:Props['pickMedia'];origin:string}){
 const s=typeof value==='string'?value:'';
 const wrap=(c:ReactNode)=><label className="vs-field"><span>{f.label}</span>{c}{f.help&&<small>{f.help}</small>}</label>;
 switch(f.type){
  case 'text':return wrap(<TextInput label={f.label} value={s} onChange={onChange}/>);
  case 'url':return wrap(<TextInput label={f.label} value={s} placeholder="/contact or https://…" onChange={onChange} list={['/','/about','/contact','/develop','/incubate','/grow','/projects','/insights','/loan-calculator','https://portal.landshopnigeria.com/applications']}/>);
  case 'textarea':return wrap(<textarea className="vs-textarea" aria-label={f.label} rows={3} value={s} onChange={e=>onChange(e.target.value)}/>);
  case 'color':return wrap(<ColorInput label={f.label} value={s} swatches={[]} onChange={onChange}/>);
  case 'number':return wrap(<input className="vs-text" type="number" aria-label={f.label} min={f.min} max={f.max} value={typeof value==='number'?value:''} onChange={e=>onChange(e.target.value===''?f.min??0:Number(e.target.value))}/>);
  case 'toggle':return <label className="vs-check"><input type="checkbox" checked={value===true} onChange={e=>onChange(e.target.checked)}/> {f.label}</label>;
  case 'select':return wrap(<select className="vs-select" aria-label={f.label} value={s} onChange={e=>onChange(e.target.value)}>{f.options?.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>);
  case 'icon':return <div className="vs-field"><span>{f.label}</span><div className="vs-icon-grid" role="radiogroup" aria-label={f.label}>{iconNames.map(n=><button type="button" role="radio" aria-checked={s===n} key={n} title={n} className={s===n?'on':''} onClick={()=>onChange(n)}>{n}</button>)}</div></div>;
  case 'image':case 'video':return <div className="vs-field"><span>{f.label}</span>
   {f.type==='image'&&s?<button type="button" className="vs-thumb" onClick={()=>pickMedia(u=>onChange(u),'image')}><img src={(s.startsWith('/')?origin:'')+s} alt=""/><b>Replace</b></button>:null}
   <div className="vs-quick"><button type="button" className="vs-btn-ghost vs-small" onClick={()=>pickMedia(u=>onChange(u),f.type==='video'?'video':'image')}>{s?'Change':'Choose'} {f.type==='image'?'image':'video'}</button>{s&&<button type="button" className="vs-btn-ghost vs-small" onClick={()=>onChange('')}>Clear</button>}</div>
   <TextInput label={f.label+' address'} value={s} onChange={onChange} placeholder={f.type==='video'?'YouTube link or /media/video.mp4':'/owner/… or library image'}/></div>;
  case 'richtext':return <div className="vs-field"><span>{f.label}</span><RichTextField value={value as RichDoc} onChange={onChange}/></div>;
  case 'list':{const list=Array.isArray(value)?value as Record<string,unknown>[]:[];const upd=(l:Record<string,unknown>[])=>onChange(l);
   return <div className="vs-field vs-list"><span>{f.label} <small>({list.length})</small></span>
    {list.map((it,i)=><details key={i} className="vs-list-item" open={list.length<=2}><summary><b>{String(it[f.fields?.[0]?.key||'']||it.title||it.name||'Item '+(i+1)).slice(0,40)}</b>
     <span className="vs-list-actions"><button type="button" className="vs-mini" aria-label="Move up" disabled={i===0} onClick={e=>{e.preventDefault();const l=[...list];[l[i-1],l[i]]=[l[i],l[i-1]];upd(l)}}><I n="up" s={12}/></button><button type="button" className="vs-mini" aria-label="Move down" disabled={i===list.length-1} onClick={e=>{e.preventDefault();const l=[...list];[l[i+1],l[i]]=[l[i],l[i+1]];upd(l)}}><I n="down" s={12}/></button><button type="button" className="vs-mini" aria-label="Duplicate item" onClick={e=>{e.preventDefault();const l=[...list];l.splice(i+1,0,{...it});upd(l)}}><I n="duplicate" s={12}/></button><button type="button" className="vs-mini" aria-label="Remove item" onClick={e=>{e.preventDefault();upd(list.filter((_,j)=>j!==i))}}><I n="close" s={12}/></button></span></summary>
     {f.fields?.map(sf=><FieldView key={sf.key} f={sf} value={it[sf.key]} pickMedia={pickMedia} origin={origin} onChange={v=>upd(list.map((x,j)=>j===i?{...x,[sf.key]:v}:x))}/>)}</details>)}
    <button type="button" className="vs-btn-ghost vs-small" onClick={()=>upd([...list,Object.fromEntries((f.fields||[]).map(sf=>[sf.key,sf.type==='toggle'?false:sf.type==='number'?0:sf.type==='select'?sf.options?.[0]?.[0]??'':'']))])}><I n="plus" s={12}/> Add item</button></div>}
 }
}
