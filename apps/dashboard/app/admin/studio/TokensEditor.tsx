'use client';
/** Global design system: brand colours, fonts, type scale, radius, shadows, spacing and button styles. */
import I from './StudioIcon';
import {useState} from 'react';
import {fontFamilies,type Tokens,type ButtonStyle} from '../../../../../packages/shared/studio/styles';
import {Group,Row,ColorInput,UnitInput,TextInput,Select,ShadowEditor} from './controls';

const colorNames:Record<string,string>={primary:'Primary (green/teal)',deep:'Deep green',orange:'Orange (brand accent)',charcoal:'Charcoal (text)',mint:'Mint (soft background)',white:'White',muted:'Muted text',line:'Lines and borders'};
export default function TokensEditor({tokens,onChange,canEdit}:{tokens:Tokens;onChange:(t:Tokens)=>void;canEdit:boolean}){
 const sw=Object.entries(tokens.colors) as [string,string][];const [newColor,setNewColor]=useState('');
 const setIn=<K extends keyof Tokens>(k:K,v:Tokens[K])=>onChange({...tokens,[k]:v});
 const btn=(b:keyof Tokens['buttons'],p:Partial<ButtonStyle>)=>setIn('buttons',{...tokens.buttons,[b]:{...tokens.buttons[b],...p}});
 return <fieldset className="vs-inspector vs-fieldset" disabled={!canEdit}>
  <div className="vs-insp-head"><div><small>Design system</small><strong>Global styles</strong></div></div>
  <p className="vs-hint vs-pad-12">Every Studio block uses these. Change a colour or the primary button here and every page updates when you publish; a single block can still override it in its own Style.</p>
  <Group title="Brand colours" open>
   {Object.entries(tokens.colors).map(([k,v])=><Row key={k} label={colorNames[k]||k}><ColorInput label={colorNames[k]||k} value={v} swatches={[]} onChange={c=>c&&setIn('colors',{...tokens.colors,[k]:c})}/></Row>)}
   <div className="vs-raw-add"><TextInput label="New colour name" value={newColor} placeholder="e.g. sand" onChange={setNewColor}/><button type="button" className="vs-btn-ghost vs-small" onClick={()=>{const k=newColor.replace(/[^a-zA-Z0-9]/g,'');if(k&&!tokens.colors[k]){setIn('colors',{...tokens.colors,[k]:'#cccccc'});setNewColor('')}}}><I n="plus" s={12}/> Add colour</button></div>
  </Group>
  <Group title="Typography" open>
   <Row label="Headings"><Select label="Heading font" value={tokens.fonts.heading} onChange={v=>v&&setIn('fonts',{...tokens.fonts,heading:v})} options={fontFamilies.map(([n,v])=>[v,n])}/></Row>
   <Row label="Body"><Select label="Body font" value={tokens.fonts.body} onChange={v=>v&&setIn('fonts',{...tokens.fonts,body:v})} options={fontFamilies.map(([n,v])=>[v,n])}/></Row>
   {(['h1','h2','h3','h4','body','small'] as const).map(k=><Row key={k} label={k.toUpperCase()}><UnitInput label={k+' size'} value={tokens.typeScale[k]} units={['px','rem']} onChange={v=>v&&setIn('typeScale',{...tokens.typeScale,[k]:v})}/></Row>)}
   <p className="vs-hint">Compact sizes read as premium: 44–52px for page titles, 30–36px for section headings.</p>
  </Group>
  <Group title="Button styles" open>
   {(['primary','secondary','outline','text'] as const).map(b=>{const s=tokens.buttons[b];return <details key={b} className="vs-details" open={b==='primary'}><summary><span className={'vs-btn-sample lsb-btn--'+b} style={{background:s.background,color:s.color,border:s.border,borderRadius:s.radius,padding:s.paddingY+' '+s.paddingX,fontWeight:Number(s.fontWeight),fontSize:s.fontSize,boxShadow:s.shadow}}>{b[0].toUpperCase()+b.slice(1)}</span></summary>
    <Row label="Fill"><ColorInput label={b+' fill'} value={s.background} swatches={sw} onChange={v=>btn(b,{background:v||'transparent'})}/></Row>
    <Row label="Text"><ColorInput label={b+' text colour'} value={s.color} swatches={sw} onChange={v=>btn(b,{color:v||'#000000'})}/></Row>
    <Row label="Hover fill"><ColorInput label={b+' hover fill'} value={s.hoverBackground} swatches={sw} onChange={v=>btn(b,{hoverBackground:v||'transparent'})}/></Row>
    <Row label="Hover text"><ColorInput label={b+' hover text'} value={s.hoverColor} swatches={sw} onChange={v=>btn(b,{hoverColor:v||'#000000'})}/></Row>
    <Row label="Border"><TextInput label={b+' border'} value={s.border} onChange={v=>btn(b,{border:v||'0 solid transparent'})}/></Row>
    <Row label="Radius"><UnitInput label={b+' radius'} value={s.radius} units={['px','rem']} onChange={v=>btn(b,{radius:v||'0'})}/></Row>
    <Row label="Padding Y"><UnitInput label={b+' vertical padding'} value={s.paddingY} units={['px']} onChange={v=>btn(b,{paddingY:v||'0'})}/></Row>
    <Row label="Padding X"><UnitInput label={b+' horizontal padding'} value={s.paddingX} units={['px']} onChange={v=>btn(b,{paddingX:v||'0'})}/></Row>
    <Row label="Weight"><Select label={b+' weight'} value={s.fontWeight} onChange={v=>btn(b,{fontWeight:v||'600'})} options={[['400','400'],['500','500'],['600','600'],['700','700']]}/></Row>
    <Row label="Size"><UnitInput label={b+' font size'} value={s.fontSize} units={['px']} onChange={v=>btn(b,{fontSize:v||'15px'})}/></Row>
    <div className="vs-sub"><span>Shadow</span><ShadowEditor value={s.shadow==='none'?'':s.shadow} swatches={sw} onChange={v=>btn(b,{shadow:v||'none'})}/></div>
   </details>})}
  </Group>
  <Group title="Corner radius presets">{Object.entries(tokens.radius).map(([k,v])=><Row key={k} label={k}><UnitInput label={'Radius '+k} value={v} units={['px','rem','%']} onChange={x=>setIn('radius',{...tokens.radius,[k]:x||'0'})}/></Row>)}</Group>
  <Group title="Shadow presets">{Object.entries(tokens.shadows).filter(([k])=>k!=='none').map(([k,v])=><div key={k} className="vs-sub"><span>{k}</span><ShadowEditor value={v} swatches={sw} onChange={x=>setIn('shadows',{...tokens.shadows,[k]:x||'none'})}/></div>)}</Group>
  <Group title="Spacing scale">{Object.entries(tokens.spacing).map(([k,v])=><Row key={k} label={k}><UnitInput label={'Spacing '+k} value={v} units={['px','rem']} onChange={x=>setIn('spacing',{...tokens.spacing,[k]:x||'0'})}/></Row>)}</Group>
  <Group title="Border styles">{Object.entries(tokens.borders).map(([k,v])=><Row key={k} label={k}><TextInput label={'Border '+k} value={v} onChange={x=>setIn('borders',{...tokens.borders,[k]:x||'0 solid transparent'})}/></Row>)}</Group>
  <Group title="Global backgrounds">{Object.entries(tokens.backgrounds).map(([k,v])=><Row key={k} label={k}><TextInput label={'Background '+k} value={v} onChange={x=>setIn('backgrounds',{...tokens.backgrounds,[k]:x||'#ffffff'})}/></Row>)}</Group>
 </fieldset>;
}
