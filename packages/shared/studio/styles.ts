/**
 * Landshop Visual Studio: style model, validation and CSS compiler.
 *
 * Every element stores a StyleMap: breakpoint -> state -> CSS property -> value.
 * Nothing here ever emits HTML or script; values are checked against a whitelist
 * of properties and a strict value grammar, and the same rules are mirrored in
 * Postgres (public.studio_valid_style). Desktop is the base; laptop, tablet and
 * mobile only override what an administrator changed on that screen size.
 */
export const breakpoints=['desktop','laptop','tablet','mobile'] as const;
export type Breakpoint=typeof breakpoints[number];
export const breakpointLabels:Record<Breakpoint,string>={desktop:'Desktop',laptop:'Laptop',tablet:'Tablet',mobile:'Mobile'};
/** Max widths used by the media queries (desktop has none). */
export const breakpointMax:Record<Exclude<Breakpoint,'desktop'>,number>={laptop:1280,tablet:1024,mobile:640};
export const previewWidths:Record<Breakpoint,number>={desktop:1440,laptop:1280,tablet:820,mobile:390};
export const states=['default','hover','focus','active','disabled'] as const;
export type StyleState=typeof states[number];
export const stateLabels:Record<StyleState,string>={default:'Default',hover:'Hover',focus:'Focus',active:'Active / click',disabled:'Disabled'};

export type StyleProps=Record<string,string>;
export type StyleMap=Partial<Record<Breakpoint,Partial<Record<StyleState,StyleProps>>>>;

const sides=['top','right','bottom','left'];
const corners=['top-left','top-right','bottom-right','bottom-left'];
/** Every property the inspector may write. Grouped as the inspector shows them. */
export const styleGroups:Record<string,string[]>={
 layout:['display','flex-direction','flex-wrap','align-items','align-content','justify-content','justify-items','align-self','justify-self','gap','row-gap','column-gap','grid-template-columns','grid-template-rows','grid-column','grid-row','grid-auto-flow','flex','flex-grow','flex-shrink','flex-basis','order'],
 size:['width','height','min-width','max-width','min-height','max-height','aspect-ratio','overflow','overflow-x','overflow-y','object-fit','object-position','box-sizing'],
 spacing:[...sides.map(s=>'margin-'+s),...sides.map(s=>'padding-'+s)],
 typography:['font-family','font-size','font-weight','font-style','line-height','letter-spacing','word-spacing','text-align','text-transform','text-decoration-line','text-decoration-style','text-decoration-color','text-shadow','color','white-space','word-break','text-wrap','-ls-text-gradient'],
 background:['background-color','background-image','background-size','background-position','background-repeat','background-attachment','background-blend-mode','background-clip'],
 borders:[...sides.flatMap(s=>['border-'+s+'-width','border-'+s+'-style','border-'+s+'-color'])],
 radius:corners.map(c=>'border-'+c+'-radius'),
 shadows:['box-shadow'],
 effects:['opacity','filter','backdrop-filter','mix-blend-mode','cursor','transform','transform-origin','rotate','scale','translate','visibility','pointer-events'],
 transitions:['transition'],
 position:['position','top','right','bottom','left','z-index','inset'],
};
export const styleProperties=new Set(Object.values(styleGroups).flat());

export const fontFamilies:[string,string][]=[
 ['Inter','"Inter", system-ui, sans-serif'],['DM Sans','"DM Sans", system-ui, sans-serif'],['Plus Jakarta Sans','"Plus Jakarta Sans", system-ui, sans-serif'],
 ['Manrope','"Manrope", system-ui, sans-serif'],['Poppins','"Poppins", system-ui, sans-serif'],['Outfit','"Outfit", system-ui, sans-serif'],
 ['Site default (Arial)','Arial, Helvetica, sans-serif'],['Serif (Georgia)','Georgia, "Times New Roman", serif'],['System UI','system-ui, sans-serif'],
];
/** Google font names used by a stylesheet, so the page can load just those. */
export const googleFonts=['Inter','DM Sans','Plus Jakarta Sans','Manrope','Poppins','Outfit'];

const LANDSHOP_URL=/url\((["']?)(https:\/\/(www\.)?landshopnigeria\.com\/|https:\/\/iwkfagzkogzidrbbezds\.supabase\.co\/storage\/v1\/object\/public\/landshop-website-public\/|\/)[A-Za-z0-9._~\/%-]{1,240}\1\)/g;
const CHARSET=/^[-#a-zA-Z0-9.%, ()\/'"_+]*$/;
const FORBIDDEN=/url\(|expression|javascript|vbscript|image-set|element\(|attr\(|env\(|@|\\|<|>|;|\{|\}/i;
const VAR=/var\(--ls-[a-z0-9-]{1,40}\)/g;

/** True when a value may be written for a property. Mirrors public.studio_valid_style_value. */
export function safeStyleValue(prop:string,raw:string):boolean{
 if(!styleProperties.has(prop)||typeof raw!=='string')return false;
 const v=raw.trim();
 if(!v||v.length>(prop==='background-image'||prop==='-ls-text-gradient'?900:prop.includes('shadow')||prop==='transition'||prop==='grid-template-columns'?400:160))return false;
 let rest=v.replace(VAR,'v');
 if(prop==='background-image')rest=rest.replace(LANDSHOP_URL,'u');
 if(!CHARSET.test(rest)||FORBIDDEN.test(rest))return false;
 // A few properties take only a closed list.
 const closed:Record<string,string[]>={
  position:['static','relative','absolute','sticky','fixed'],display:['block','inline','inline-block','flex','inline-flex','grid','inline-grid','none','contents'],
  'background-clip':['border-box','padding-box','content-box','text'],'pointer-events':['auto','none'],visibility:['visible','hidden'],
  'box-sizing':['border-box','content-box'],
 };
 if(closed[prop])return closed[prop].includes(v);
 if(prop==='font-family')return /^[a-zA-Z0-9 ,"'-]+$/.test(v);
 if(prop==='z-index')return /^-?\d{1,4}$|^auto$/.test(v);
 return true;
}

export function cleanStyleProps(props:unknown):StyleProps{
 const out:StyleProps={};
 if(!props||typeof props!=='object'||Array.isArray(props))return out;
 for(const [k,v] of Object.entries(props as Record<string,unknown>))if(typeof v==='string'&&safeStyleValue(k,v))out[k]=v.trim();
 return out;
}
/** Keeps only valid breakpoints, states and values. */
export function cleanStyleMap(map:unknown):StyleMap{
 const out:StyleMap={};
 if(!map||typeof map!=='object'||Array.isArray(map))return out;
 for(const bp of breakpoints){const b=(map as Record<string,unknown>)[bp];if(!b||typeof b!=='object')continue;
  for(const st of states){const p=cleanStyleProps((b as Record<string,unknown>)[st]);if(Object.keys(p).length){out[bp]={...out[bp],[st]:p}}}}
 return out;
}

function declarations(props:StyleProps){
 const out:string[]=[];
 for(const [k,v] of Object.entries(props)){
  if(k==='-ls-text-gradient'){out.push('background-image:'+v,'-webkit-background-clip:text','background-clip:text','-webkit-text-fill-color:transparent','color:transparent');continue}
  if(k==='background-clip'&&v==='text'){out.push('-webkit-background-clip:text','background-clip:text');continue}
  if(k==='backdrop-filter')out.push('-webkit-backdrop-filter:'+v);
  out.push(k+':'+v);
 }
 return out.join(';');
}
function stateSelector(cls:string,state:StyleState){
 if(state==='hover')return cls+':hover';
 if(state==='focus')return cls+':focus-visible,'+cls+':focus-within';
 if(state==='active')return cls+':active,'+cls+'.ls-is-active';
 if(state==='disabled')return cls+':disabled,'+cls+'[aria-disabled="true"]';
 return cls;
}
function wrap(bp:Breakpoint,state:StyleState,rule:string){
 let r=rule;if(state==='hover')r='@media (hover:hover){'+r+'}';
 if(bp!=='desktop')r='@media (max-width:'+breakpointMax[bp]+'px){'+r+'}';
 return r;
}
/** CSS for one element class. `important` is used for overlays on coded pages. */
export function compileStyleMap(selector:string,map:StyleMap,important=false){
 if(/[{};<@]/.test(selector))return '';
 const out:string[]=[];
 for(const bp of breakpoints)for(const st of states){
  const props=map[bp]?.[st];if(!props)continue;const clean=cleanStyleProps(props);if(!Object.keys(clean).length)continue;
  let decl=declarations(clean);if(important)decl=decl.split(';').map(d=>d+'!important').join(';');
  out.push(wrap(bp,st,selector.split(',').map(s=>stateSelector(s.trim(),st)).join(',')+'{'+decl+'}'));
 }
 return out.join('\n');
}

/* ---------- Animation and interaction ---------- */
export const animationPresets:Record<string,{label:string;keyframes:string}>={
 'ls-fx-fade-in':{label:'Fade in',keyframes:'from{opacity:0}to{opacity:1}'},
 'ls-fx-fade-up':{label:'Fade up',keyframes:'from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}'},
 'ls-fx-fade-down':{label:'Fade down',keyframes:'from{opacity:0;transform:translateY(-28px)}to{opacity:1;transform:none}'},
 'ls-fx-slide-left':{label:'Slide in from right',keyframes:'from{opacity:0;transform:translateX(48px)}to{opacity:1;transform:none}'},
 'ls-fx-slide-right':{label:'Slide in from left',keyframes:'from{opacity:0;transform:translateX(-48px)}to{opacity:1;transform:none}'},
 'ls-fx-zoom-in':{label:'Zoom in',keyframes:'from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}'},
 'ls-fx-zoom-out':{label:'Zoom out',keyframes:'from{opacity:0;transform:scale(1.08)}to{opacity:1;transform:none}'},
 'ls-fx-flip-up':{label:'Flip up',keyframes:'from{opacity:0;transform:perspective(800px) rotateX(18deg)}to{opacity:1;transform:none}'},
 'ls-fx-blur-in':{label:'Blur in',keyframes:'from{opacity:0;filter:blur(10px)}to{opacity:1;filter:none}'},
 'ls-fx-fade-out':{label:'Fade out (exit)',keyframes:'from{opacity:1}to{opacity:0}'},
 'ls-fx-slide-out-down':{label:'Slide out down (exit)',keyframes:'from{opacity:1;transform:none}to{opacity:0;transform:translateY(28px)}'},
 'ls-fx-float':{label:'Float (loop)',keyframes:'0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}'},
 'ls-fx-pulse':{label:'Pulse (loop)',keyframes:'0%,100%{transform:scale(1)}50%{transform:scale(1.04)}'},
 'ls-fx-glow':{label:'Orange glow (loop)',keyframes:'0%,100%{box-shadow:0 0 0 0 rgba(242,107,16,0)}50%{box-shadow:0 0 0 10px rgba(242,107,16,.18)}'},
 'ls-fx-gradient-shift':{label:'Moving gradient (loop)',keyframes:'0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}'},
 'ls-fx-spin':{label:'Spin (loop)',keyframes:'to{transform:rotate(360deg)}'},
 'ls-fx-shake':{label:'Shake',keyframes:'0%,100%{transform:none}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}'},
 'ls-fx-bounce':{label:'Bounce',keyframes:'0%,100%{transform:translateY(0)}40%{transform:translateY(-14px)}60%{transform:translateY(-6px)}'},
 'ls-fx-parallax':{label:'Parallax (moves while scrolling)',keyframes:'from{transform:translateY(40px)}to{transform:translateY(-40px)}'},
 'ls-fx-loading':{label:'Loading shimmer (loop)',keyframes:'0%{opacity:.45}50%{opacity:1}100%{opacity:.45}'},
};
export const easings=['ease','ease-in','ease-out','ease-in-out','linear','cubic-bezier(0.22, 1, 0.36, 1)','cubic-bezier(0.34, 1.56, 0.64, 1)'];
export type AnimationSpec={preset:string;trigger:'load'|'scroll'|'hover'|'click'|'scroll-linked';duration:number;delay:number;easing:string;iterations:string;direction:'normal'|'reverse'|'alternate'|'alternate-reverse';fill:'both'|'forwards'|'none'};
export const defaultAnimation:AnimationSpec={preset:'ls-fx-fade-up',trigger:'scroll',duration:800,delay:0,easing:'ease-out',iterations:'1',direction:'normal',fill:'both'};
export function cleanAnimation(a:unknown):AnimationSpec|null{
 if(!a||typeof a!=='object')return null;const x=a as Partial<AnimationSpec>;
 if(!x.preset||!Object.hasOwn(animationPresets,x.preset))return null;
 const num=(n:unknown,max:number)=>typeof n==='number'&&isFinite(n)?Math.max(0,Math.min(max,Math.round(n))):0;
 return {preset:x.preset,trigger:(['load','scroll','hover','click','scroll-linked'] as const).includes(x.trigger as AnimationSpec['trigger'])?x.trigger as AnimationSpec['trigger']:'scroll',
  duration:num(x.duration,20000)||800,delay:num(x.delay,20000),easing:easings.includes(String(x.easing))?String(x.easing):'ease-out',
  iterations:/^(infinite|[1-9]|1\d|20)$/.test(String(x.iterations))?String(x.iterations):'1',
  direction:(['normal','reverse','alternate','alternate-reverse'] as const).includes(x.direction as AnimationSpec['direction'])?x.direction as AnimationSpec['direction']:'normal',
  fill:(['both','forwards','none'] as const).includes(x.fill as AnimationSpec['fill'])?x.fill as AnimationSpec['fill']:'both'};
}
/** Interaction helpers that need a child selector. */
export type Effects={imageZoom?:boolean;hoverLift?:boolean;underlineLinks?:boolean};
export function compileAnimation(cls:string,a:AnimationSpec|null,fx?:Effects){
 const out:string[]=[];const used=new Set<string>();
 if(a){
  used.add(a.preset);
  const anim=a.preset+' '+a.duration+'ms '+a.easing+' '+a.delay+'ms '+a.iterations+' '+a.direction+' '+a.fill;
  if(a.trigger==='load')out.push(cls+'{animation:'+anim+'}');
  else if(a.trigger==='scroll')out.push(cls+'.ls-in{animation:'+anim+'}',cls+':not(.ls-in){opacity:0}');
  else if(a.trigger==='hover')out.push('@media (hover:hover){'+cls+':hover{animation:'+anim+'}}');
  else if(a.trigger==='click')out.push(cls+'.ls-clicked{animation:'+anim+'}');
  else out.push('@supports (animation-timeline:view()){'+cls+'{animation:'+a.preset+' linear both;animation-timeline:view();animation-range:entry 0% exit 100%}}');
 }
 if(fx?.imageZoom)out.push(cls+'{overflow:hidden}',cls+' img{transition:transform .6s ease}','@media (hover:hover){'+cls+':hover img{transform:scale(1.08)}}');
 if(fx?.hoverLift)out.push(cls+'{transition:transform .3s ease, box-shadow .3s ease}','@media (hover:hover){'+cls+':hover{transform:translateY(-6px);box-shadow:0 18px 40px rgba(7,63,52,.16)}}');
 if(fx?.underlineLinks)out.push(cls+' a{text-decoration:underline;text-underline-offset:3px}');
 const keyframes=[...used].map(n=>'@keyframes '+n+'{'+animationPresets[n].keyframes+'}');
 // Visitors who ask for less motion get the finished state straight away.
 const motion=out.length?['@media (prefers-reduced-motion:no-preference){'+out.join('')+'}','@media (prefers-reduced-motion:reduce){'+cls+'{opacity:1!important;animation:none!important}}']:[];
 return [...keyframes,...motion].join('\n');
}

/* ---------- Design tokens ---------- */
export type ButtonStyle={background:string;color:string;border:string;radius:string;paddingY:string;paddingX:string;fontWeight:string;fontSize:string;hoverBackground:string;hoverColor:string;shadow:string};
export type Tokens={
 colors:Record<string,string>;fonts:{heading:string;body:string};
 typeScale:{h1:string;h2:string;h3:string;h4:string;body:string;small:string};
 radius:Record<string,string>;shadows:Record<string,string>;spacing:Record<string,string>;borders:Record<string,string>;
 buttons:Record<'primary'|'secondary'|'outline'|'text',ButtonStyle>;
 backgrounds:Record<string,string>;
};
export const defaultTokens:Tokens={
 colors:{primary:'#2ba47a',deep:'#073f34',orange:'#f26b10',charcoal:'#1d2925',mint:'#edf8f4',white:'#ffffff',muted:'#5e756d',line:'#dde9e3'},
 fonts:{heading:'"Plus Jakarta Sans", system-ui, sans-serif',body:'"Inter", system-ui, sans-serif'},
 typeScale:{h1:'48px',h2:'34px',h3:'24px',h4:'18px',body:'16px',small:'13px'},
 radius:{none:'0',sm:'6px',md:'12px',lg:'20px',pill:'999px'},
 shadows:{none:'none',sm:'0 4px 14px rgba(7,63,52,0.08)',md:'0 10px 30px rgba(7,63,52,0.14)',lg:'0 18px 48px rgba(7,63,52,0.22)'},
 spacing:{xs:'8px',sm:'16px',md:'24px',lg:'48px',xl:'80px'},
 borders:{thin:'1px solid #dde9e3',brand:'2px solid #2ba47a',accent:'2px solid #f26b10'},
 buttons:{
  primary:{background:'#f26b10',color:'#ffffff',border:'0 solid transparent',radius:'10px',paddingY:'12px',paddingX:'22px',fontWeight:'600',fontSize:'15px',hoverBackground:'#d95c08',hoverColor:'#ffffff',shadow:'none'},
  secondary:{background:'#073f34',color:'#ffffff',border:'0 solid transparent',radius:'10px',paddingY:'12px',paddingX:'22px',fontWeight:'600',fontSize:'15px',hoverBackground:'#2ba47a',hoverColor:'#ffffff',shadow:'none'},
  outline:{background:'transparent',color:'#073f34',border:'1px solid #073f34',radius:'10px',paddingY:'11px',paddingX:'21px',fontWeight:'600',fontSize:'15px',hoverBackground:'#073f34',hoverColor:'#ffffff',shadow:'none'},
  text:{background:'transparent',color:'#f26b10',border:'0 solid transparent',radius:'0',paddingY:'4px',paddingX:'0',fontWeight:'600',fontSize:'15px',hoverBackground:'transparent',hoverColor:'#073f34',shadow:'none'},
 },
 backgrounds:{page:'#ffffff',soft:'#edf8f4',dark:'#073f34',brandGradient:'linear-gradient(135deg, #073f34 0%, #2ba47a 100%)'},
};
const tokenValue=(v:unknown,max=300)=>typeof v==='string'&&v.length<=max&&CHARSET.test(v.replace(VAR,'v'))&&!FORBIDDEN.test(v);
const tokenKey=(k:string)=>/^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(k);
/** Validates a token set; anything invalid falls back to the default. */
export function cleanTokens(t:unknown):Tokens{
 const src=(t&&typeof t==='object'?t:{}) as Partial<Record<keyof Tokens,unknown>>;
 const rec=(x:unknown,def:Record<string,string>)=>{const out:Record<string,string>={...def};if(x&&typeof x==='object')for(const [k,v] of Object.entries(x as Record<string,unknown>))if(tokenKey(k)&&tokenValue(v))out[k]=v as string;return out};
 const buttons={} as Tokens['buttons'];
 for(const b of ['primary','secondary','outline','text'] as const)buttons[b]=rec((src.buttons as Record<string,unknown>|undefined)?.[b],defaultTokens.buttons[b]) as ButtonStyle;
 return {colors:rec(src.colors,defaultTokens.colors),fonts:rec(src.fonts,defaultTokens.fonts) as Tokens['fonts'],typeScale:rec(src.typeScale,defaultTokens.typeScale) as Tokens['typeScale'],
  radius:rec(src.radius,defaultTokens.radius),shadows:rec(src.shadows,defaultTokens.shadows),spacing:rec(src.spacing,defaultTokens.spacing),borders:rec(src.borders,defaultTokens.borders),
  buttons,backgrounds:rec(src.backgrounds,defaultTokens.backgrounds)};
}
const kebab=(s:string)=>s.replace(/[A-Z]/g,m=>'-'+m.toLowerCase());
/** CSS variables plus the global button and heading styles every Studio block uses. */
export function compileTokens(input:unknown){
 const t=cleanTokens(input);const vars:string[]=[];
 const add=(prefix:string,r:Record<string,string>)=>{for(const [k,v] of Object.entries(r))vars.push('--ls-'+prefix+'-'+kebab(k)+':'+v)};
 add('color',t.colors);add('font',t.fonts);add('size',t.typeScale);add('radius',t.radius);add('shadow',t.shadows);add('space',t.spacing);add('border',t.borders);add('bg',t.backgrounds);
 const btn=Object.entries(t.buttons).map(([k,b])=>'.lsb-btn--'+k+'{background:'+b.background+';color:'+b.color+';border:'+b.border+';border-radius:'+b.radius+';padding:'+b.paddingY+' '+b.paddingX+';font-weight:'+b.fontWeight+';font-size:'+b.fontSize+';box-shadow:'+b.shadow+'}@media (hover:hover){.lsb-btn--'+k+':hover{background:'+b.hoverBackground+';color:'+b.hoverColor+'}}');
 return ':root{'+vars.join(';')+'}\n.lsb-root{font-family:var(--ls-font-body);color:var(--ls-color-charcoal)}\n.lsb-root :is(h1,h2,h3,h4){font-family:var(--ls-font-heading)}\n'+btn.join('\n');
}
