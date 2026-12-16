export type SiteEdit={id?:string;route:string;selector:string;kind:'text'|'link'|'image'|'video'|'style';node_index:number;original:string;replacement:string;state:'draft'|'published'|'archived';version:number;reason?:string;updated_at?:string};
export function safeContentURL(value:string,kind:'link'|'image'|'video'){
 if(value.startsWith('/')&&!value.startsWith('//')&&!/[\\\x00-\x20]/.test(value))return true;
 try{const u=new URL(value);if(kind==='image'||kind==='video')return u.protocol==='https:'&&['www.landshopnigeria.com','landshopnigeria.com','iwkfagzkogzidrbbezds.supabase.co'].includes(u.hostname);return ['https:','mailto:','tel:'].includes(u.protocol)}catch{return false}
}
export function publicContentRoute(route:string){return /^\/(?:[a-zA-Z0-9_-]+\/?)*$/.test(route)&&!/^\/(api|auth|staff|admin|dashboard|sign|reset|account|newsletter)(?:[/-]|$)/.test(route)}
// Owner request (16 Dec 2026, round 2): the editor may change everything visual:
// colours, gradients, borders, shadows, radius, effects, transitions, hover and click
// states and preset animations (on load or when scrolled into view).
export const pageStyleProperties=['color','background-color','background','background-size','background-position','background-repeat','background-attachment','font-size','font-weight','font-family','font-style','line-height','letter-spacing','text-align','text-transform','text-decoration','text-shadow','padding','margin','gap','border','border-color','border-width','border-style','border-radius','box-shadow','outline','opacity','transform','filter','backdrop-filter','cursor','display','grid-template-columns','flex-direction','flex-wrap','align-items','justify-content','width','max-width','min-width','height','min-height','overflow','order','transition','animation','animation-timeline','background-image'] as const;
export const pageStyleStates=['base','tablet','mobile','hover','active'] as const;
/** Preset animations. Their keyframes are emitted with the rule, so the website needs no extra CSS. */
export const animationPresets:Record<string,string>={
 'ls-fx-fade-in':'from{opacity:0}to{opacity:1}',
 'ls-fx-fade-up':'from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}',
 'ls-fx-fade-down':'from{opacity:0;transform:translateY(-28px)}to{opacity:1;transform:none}',
 'ls-fx-slide-left':'from{opacity:0;transform:translateX(48px)}to{opacity:1;transform:none}',
 'ls-fx-slide-right':'from{opacity:0;transform:translateX(-48px)}to{opacity:1;transform:none}',
 'ls-fx-zoom-in':'from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}',
 'ls-fx-float':'0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}',
 'ls-fx-pulse':'0%,100%{transform:scale(1)}50%{transform:scale(1.04)}',
 'ls-fx-glow':'0%,100%{box-shadow:0 0 0 0 rgba(242,107,16,.0)}50%{box-shadow:0 0 0 10px rgba(242,107,16,.18)}',
 'ls-fx-gradient-shift':'0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}',
 'ls-fx-spin':'to{transform:rotate(360deg)}',
 'ls-fx-shake':'0%,100%{transform:none}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}'
};
const motionWord=/^(\d{1,2}(\.\d{1,3})?m?s|infinite|\d{1,2}|linear|ease|ease-in|ease-out|ease-in-out|both|forwards|backwards|none|normal|reverse|alternate|alternate-reverse|running|paused)$/;
const transitionWord=/^(all|color|background|background-color|background-position|border-color|box-shadow|opacity|transform|filter|width|height|\d{1,2}(\.\d{1,3})?m?s|linear|ease|ease-in|ease-out|ease-in-out)$/;
const gradient=/^((repeating-)?(linear|radial|conic)-gradient\([-#a-zA-Z0-9.% ,()]+\)\s*,?\s*)+$/;
/** background-image may only point at a Landshop-hosted image (same rule as the database). */
export const safeBackgroundImage=(v:string)=>v.length<=300&&/^url\((https:\/\/(www\.)?landshopnigeria\.com|https:\/\/iwkfagzkogzidrbbezds\.supabase\.co\/storage\/v1\/object\/public\/landshop-website-public)?\/[A-Za-z0-9._\/-]+\)$/.test(v);
export function safeStyleValue(k:string,v:string){
 if(k==='background-image')return safeBackgroundImage(v)||(v.length<=600&&gradient.test(v));
 if(v.length>(k==='background'||k==='box-shadow'||k==='text-shadow'?600:200)||!/^[-#a-zA-Z0-9.% ,()_]+$/.test(v))return false;
 if(/url|expression|image-set|element\(|attr\(|env\(|@|\\/i.test(v))return false;
 if(k==='background')return /^[a-zA-Z]+$|^#[0-9a-fA-F]{3,8}$|^rgba?\(/.test(v)||gradient.test(v);
 if(k==='animation'){const t=v.trim().split(/\s+/);return t.length<=7&&Object.hasOwn(animationPresets,t[0])&&t.slice(1).every(w=>motionWord.test(w))}
 if(k==='animation-timeline')return ['auto','view()'].includes(v);
 if(k==='transition')return v.split(',').length<=4&&v.split(',').every(part=>{const t=part.trim().split(/\s+/);return t.length>=1&&t.length<=4&&t.every(w=>transitionWord.test(w))});
 return true;
}
export function parsePageStyle(raw:string):Record<string,Record<string,string>>|null{try{if(raw.length>8000)return null;const j=JSON.parse(raw);if(!j||typeof j!=='object'||Array.isArray(j))return null;for(const [state,props] of Object.entries(j)){if(!(pageStyleStates as readonly string[]).includes(state)||!props||typeof props!=='object'||Array.isArray(props))return null;for(const [k,v] of Object.entries(props)){if(!(pageStyleProperties as readonly string[]).includes(k)||typeof v!=='string'||!safeStyleValue(k,v))return null}}return j}catch{return null}}
export function pageStyleCSS(selector:string,raw:string){
 const j=parsePageStyle(raw);if(!j||/[{};@<]/.test(selector))return '';
 const used=new Set<string>();
 const body=(props:Record<string,string>)=>Object.entries(props).filter(([k])=>k!=='animation-timeline'&&k!=='animation').map(([k,v])=>k+':'+v+'!important').join(';');
 const out:string[]=[];
 for(const [state,props] of Object.entries(j)){
  const css=body(props);
  const sel=state==='hover'?selector+':hover':state==='active'?selector+':active,'+selector+':focus-visible':selector;
  const rule=css?sel+'{'+css+'}':'';
  if(rule)out.push(state==='tablet'?'@media(max-width:1100px){'+rule+'}':state==='mobile'?'@media(max-width:760px){'+rule+'}':state==='hover'?'@media(hover:hover){'+rule+'}':rule);
  if(props.animation){
   const name=props.animation.trim().split(/\s+/)[0];used.add(name);
   let anim=sel+'{animation:'+props.animation+'!important}';
   if(state==='tablet')anim='@media(max-width:1100px){'+anim+'}';else if(state==='mobile')anim='@media(max-width:760px){'+anim+'}';
   out.push('@media(prefers-reduced-motion:no-preference){'+anim+'}');
   if(props['animation-timeline']==='view()')out.push('@supports(animation-timeline:view()){@media(prefers-reduced-motion:no-preference){'+sel+'{animation-timeline:view()!important;animation-range:entry 0% cover 35%!important;animation-fill-mode:both!important}}}');
  }
 }
 return [...Array.from(used).map(n=>'@keyframes '+n+'{'+animationPresets[n]+'}'),...out].join('\n');
}
