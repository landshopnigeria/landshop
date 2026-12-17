/**
 * Landshop Visual Studio: block document schema.
 *
 * A page or section is a tree of StudioNodes. `type` must be a registered block,
 * `props` only hold plain data (text, numbers, booleans, Landshop/safe links and
 * lists of those), `style` is a StyleMap (see styles.ts). No HTML, scripts or
 * arbitrary class names are ever stored: the website renders each type with its
 * own React component.
 */
import {cleanStyleMap,cleanAnimation,type StyleMap,type AnimationSpec,type Effects,type Breakpoint,breakpoints} from './styles';
import {cleanRichText,type RichDoc} from './richtext';

export type StudioNode={id:string;type:string;name?:string;props:Record<string,unknown>;style?:StyleMap;
 hidden?:Partial<Record<Breakpoint,boolean>>;locked?:boolean;animation?:AnimationSpec|null;effects?:Effects;children?:StudioNode[];
 /** A link to a global component document: the site renders the global's tree in place. */
 globalRef?:string};
export type SeoFields={title?:string;description?:string;ogImage?:string;canonical?:string;noindex?:boolean};
export type StudioDocKind='page'|'section'|'global'|'template'|'tokens';
export type Placement={route:string;anchor:string;position:'before'|'after'|'start'|'end'};

export type FieldType='text'|'textarea'|'richtext'|'url'|'image'|'video'|'select'|'number'|'toggle'|'icon'|'color'|'list';
export type Field={key:string;label:string;type:FieldType;options?:[string,string][];min?:number;max?:number;fields?:Field[];help?:string;max_items?:number};
export type BlockDef={type:string;label:string;category:'Layout'|'Basic'|'Advanced'|'Landshop';icon:string;container?:boolean;
 /** Types a container accepts; undefined = any non-column block. */
 accepts?:string[];fields:Field[];defaults:Record<string,unknown>;defaultStyle?:StyleMap;defaultChildren?:()=>StudioNode[]};

export const iconNames=['home','building','land','chart','briefcase','users','shield','document','wallet','key','compass','calendar','help','mail','phone','pin','search','heart','sparkles','clock','grid','list','camera','check','calculator','settings','share','arrow','external','book','user','headset'];
const iconOptions=iconNames.map(n=>[n,n] as [string,string]);
const buttonVariant:Field={key:'variant',label:'Button style',type:'select',options:[['primary','Primary (orange)'],['secondary','Secondary (green)'],['outline','Outline'],['text','Text link']]};
const sourceField=(label:string):Field=>({key:'source',label,type:'select',options:[['site','Use the website’s own list'],['custom','My own items below']]});

/** Portal application forms (apps/portal/lib/landshop-forms.ts). Links only, never a second form. */
export const portalForms:[string,string][]=[['','All applications'],['develop','Develop'],['incubate','Incubate'],['grow','Grow'],['mortgage','Mortgage'],['thrift','Thrift'],['realtor','Realtor'],['partnership','Partnership']];

const id=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
export const newId=()=>('n'+id()).slice(0,16);
const N=(type:string,props:Record<string,unknown>={},children?:StudioNode[],style?:StyleMap):StudioNode=>({id:newId(),type,props:{...blockDefaults(type),...props},...(children?{children}:{}),...(style?{style}:{})});

const pad=(y:string,x='5%'):StyleMap=>({desktop:{default:{'padding-top':y,'padding-bottom':y,'padding-left':x,'padding-right':x}},mobile:{default:{'padding-top':'48px','padding-bottom':'48px'}}});

export const blocks:BlockDef[]=[
 // Layout
 {type:'section',label:'Section',category:'Layout',icon:'grid',container:true,fields:[{key:'tag',label:'HTML element',type:'select',options:[['section','Section'],['div','Plain block'],['header','Header'],['aside','Aside']]},{key:'anchor',label:'Anchor id (for #links)',type:'text'},{key:'backgroundVideo',label:'Background video (Landshop-hosted .mp4)',type:'video'},{key:'maxWidth',label:'Content width',type:'select',options:[['1240px','Standard (1240px)'],['960px','Narrow (960px)'],['1440px','Wide (1440px)'],['none','Full width']]}],defaults:{tag:'section',anchor:'',backgroundVideo:'',maxWidth:'1240px'},defaultStyle:pad('80px')},
 {type:'container',label:'Container',category:'Layout',icon:'grid',container:true,fields:[{key:'tag',label:'HTML element',type:'select',options:[['div','Block'],['article','Article'],['nav','Navigation']]},{key:'href',label:'Make the whole box a link',type:'url'}],defaults:{tag:'div',href:''},defaultStyle:{desktop:{default:{display:'flex','flex-direction':'column','row-gap':'16px'}}}},
 {type:'columns',label:'Columns',category:'Layout',icon:'grid',container:true,accepts:['column'],fields:[{key:'count',label:'Columns',type:'select',options:[['2','2 columns'],['3','3 columns'],['4','4 columns'],['custom','Custom (set grid columns in Layout)']]},{key:'stackOn',label:'Stack into one column on',type:'select',options:[['mobile','Mobile'],['tablet','Tablet and mobile'],['never','Never']]}],defaults:{count:'2',stackOn:'mobile'},
  defaultStyle:{desktop:{default:{display:'grid','grid-template-columns':'repeat(2, minmax(0, 1fr))','column-gap':'32px','row-gap':'32px'}}},defaultChildren:()=>[N('column'),N('column')]},
 {type:'column',label:'Column',category:'Layout',icon:'list',container:true,fields:[],defaults:{},defaultStyle:{desktop:{default:{display:'flex','flex-direction':'column','row-gap':'16px','min-width':'0'}}}},
 // Basic
 {type:'heading',label:'Heading',category:'Basic',icon:'document',fields:[{key:'text',label:'Text',type:'textarea'},{key:'level',label:'Level',type:'select',options:[['h1','H1 (page title)'],['h2','H2'],['h3','H3'],['h4','H4']]}],defaults:{text:'A clear, confident heading',level:'h2'}},
 {type:'paragraph',label:'Paragraph',category:'Basic',icon:'list',fields:[{key:'text',label:'Text',type:'textarea'}],defaults:{text:'Write a short paragraph that explains the idea in plain words.'}},
 {type:'richtext',label:'Rich text',category:'Basic',icon:'book',fields:[{key:'doc',label:'Content',type:'richtext'}],defaults:{doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Rich text with '},{type:'text',text:'bold',marks:[{type:'bold'}]},{type:'text',text:' and links.'}]}]}}},
 {type:'image',label:'Image',category:'Basic',icon:'camera',fields:[{key:'src',label:'Image',type:'image'},{key:'alt',label:'Alternative text',type:'text',help:'Describe the picture for people using screen readers.'},{key:'caption',label:'Caption',type:'text'},{key:'href',label:'Link (optional)',type:'url'},{key:'fit',label:'Fit',type:'select',options:[['cover','Fill (crop)'],['contain','Fit inside'],['fill','Stretch']]},{key:'focalX',label:'Focal point across (%)',type:'number',min:0,max:100},{key:'focalY',label:'Focal point down (%)',type:'number',min:0,max:100},{key:'loading',label:'Loading',type:'select',options:[['lazy','When scrolled near (faster page)'],['eager','Straight away (top of page)']]}],defaults:{src:'/owner/2026/slider-01.webp',alt:'Landshop estate',caption:'',href:'',fit:'cover',focalX:50,focalY:50,loading:'lazy'},defaultStyle:{desktop:{default:{width:'100%','border-top-left-radius':'12px','border-top-right-radius':'12px','border-bottom-right-radius':'12px','border-bottom-left-radius':'12px'}}}},
 {type:'video',label:'Video',category:'Basic',icon:'camera',fields:[{key:'src',label:'Video (Landshop .mp4 or YouTube link)',type:'video'},{key:'poster',label:'Cover image',type:'image'},{key:'autoplay',label:'Play automatically (muted)',type:'toggle'},{key:'loop',label:'Loop',type:'toggle'},{key:'controls',label:'Show controls',type:'toggle'},{key:'title',label:'Accessible title',type:'text'}],defaults:{src:'',poster:'',autoplay:false,loop:false,controls:true,title:'Landshop video'},defaultStyle:{desktop:{default:{width:'100%','aspect-ratio':'16 / 9'}}}},
 {type:'button',label:'Button',category:'Basic',icon:'arrow',fields:[{key:'label',label:'Label',type:'text'},{key:'href',label:'Link',type:'url'},buttonVariant,{key:'icon',label:'Icon',type:'select',options:[['','None'],...iconOptions]},{key:'newTab',label:'Open in a new tab',type:'toggle'},{key:'disabled',label:'Disabled',type:'toggle'}],defaults:{label:'Get Started',href:'/contact',variant:'primary',icon:'arrow',newTab:false,disabled:false},defaultStyle:{desktop:{default:{'align-self':'flex-start'}}}},
 {type:'icon',label:'Icon',category:'Basic',icon:'sparkles',fields:[{key:'name',label:'Icon',type:'icon'},{key:'size',label:'Size (px)',type:'number',min:12,max:160},{key:'label',label:'Accessible label (blank = decorative)',type:'text'}],defaults:{name:'home',size:28,label:''},defaultStyle:{desktop:{default:{color:'#2ba47a'}}}},
 {type:'divider',label:'Divider',category:'Basic',icon:'list',fields:[],defaults:{},defaultStyle:{desktop:{default:{'border-top-width':'1px','border-top-style':'solid','border-top-color':'#dde9e3',width:'100%','margin-top':'16px','margin-bottom':'16px'}}}},
 {type:'spacer',label:'Spacer',category:'Basic',icon:'list',fields:[],defaults:{},defaultStyle:{desktop:{default:{height:'48px'}},mobile:{default:{height:'24px'}}}},
 {type:'list',label:'List',category:'Basic',icon:'list',fields:[{key:'style',label:'Style',type:'select',options:[['check','Check marks'],['bullet','Bullets'],['number','Numbers']]},{key:'items',label:'Items',type:'list',fields:[{key:'text',label:'Text',type:'text'}]}],defaults:{style:'check',items:[{text:'Verified titles'},{text:'Flexible payment plans'},{text:'Transparent pricing'}]}},
 {type:'badge',label:'Badge',category:'Basic',icon:'sparkles',fields:[{key:'label',label:'Label',type:'text'}],defaults:{label:'New'},defaultStyle:{desktop:{default:{'background-color':'#edf8f4',color:'#073f34','padding-top':'4px','padding-bottom':'4px','padding-left':'10px','padding-right':'10px','border-top-left-radius':'999px','border-top-right-radius':'999px','border-bottom-right-radius':'999px','border-bottom-left-radius':'999px','font-size':'12px','font-weight':'600','align-self':'flex-start'}}}},
 // Advanced
 {type:'gallery',label:'Image gallery',category:'Advanced',icon:'camera',fields:[{key:'columns',label:'Columns',type:'select',options:[['2','2'],['3','3'],['4','4']]},{key:'lightbox',label:'Open large when clicked',type:'toggle'},{key:'images',label:'Images',type:'list',fields:[{key:'src',label:'Image',type:'image'},{key:'alt',label:'Alternative text',type:'text'},{key:'caption',label:'Caption',type:'text'}]}],defaults:{columns:'3',lightbox:true,images:[{src:'/owner/2026/slider-01.webp',alt:'Landshop estate',caption:''},{src:'/owner/2026/slider-02.webp',alt:'Landshop homes',caption:''},{src:'/owner/2026/slider-03.webp',alt:'Landshop development',caption:''}]}},
 {type:'slider',label:'Slider / carousel',category:'Advanced',icon:'grid',fields:[{key:'autoplay',label:'Move automatically',type:'toggle'},{key:'interval',label:'Seconds per slide',type:'number',min:2,max:30},{key:'perView',label:'Slides visible (desktop)',type:'select',options:[['1','1 (full slider)'],['2','2'],['3','3 (carousel)']]},{key:'slides',label:'Slides',type:'list',fields:[{key:'image',label:'Image',type:'image'},{key:'title',label:'Title',type:'text'},{key:'text',label:'Text',type:'textarea'},{key:'buttonLabel',label:'Button label',type:'text'},{key:'buttonHref',label:'Button link',type:'url'}]}],defaults:{autoplay:true,interval:6,perView:'1',slides:[{image:'/owner/2026/slider-01.webp',title:'Own a home you can afford',text:'Flexible plans for every Nigerian.',buttonLabel:'Get Started',buttonHref:'/contact'},{image:'/owner/2026/slider-02.webp',title:'Invest with confidence',text:'Verified estates and clear titles.',buttonLabel:'Learn more',buttonHref:'/incubate'}]}},
 {type:'testimonials',label:'Testimonials',category:'Advanced',icon:'heart',fields:[sourceField('Testimonials'),{key:'layout',label:'Layout',type:'select',options:[['grid','Grid'],['carousel','Carousel']]},{key:'items',label:'My testimonials',type:'list',fields:[{key:'quote',label:'Quote',type:'textarea'},{key:'name',label:'Name',type:'text'},{key:'location',label:'Location / role',type:'text'},{key:'image',label:'Photo (with consent)',type:'image'}]}],defaults:{source:'site',layout:'grid',items:[]}},
 {type:'propertyCards',label:'Property cards',category:'Landshop',icon:'home',fields:[{key:'columns',label:'Columns',type:'select',options:[['2','2'],['3','3'],['4','4']]},{key:'items',label:'Properties',type:'list',fields:[{key:'image',label:'Image',type:'image'},{key:'title',label:'Title',type:'text'},{key:'location',label:'Location',type:'text'},{key:'price',label:'Price',type:'text'},{key:'tag',label:'Tag',type:'text'},{key:'href',label:'Link',type:'url'}]}],defaults:{columns:'3',items:[{image:'/owner/2026/slider-01.webp',title:'Famous Gardens',location:'Ogun State',price:'From ₦4,500,000',tag:'Selling',href:'/projects'},{image:'/owner/2026/slider-02.webp',title:'Merit Park',location:'Lagos',price:'Enquire',tag:'New',href:'/projects'},{image:'/owner/2026/slider-03.webp',title:'Green Island',location:'Lagos',price:'Enquire',tag:'',href:'/projects'}]}},
 {type:'projectCards',label:'Project cards',category:'Landshop',icon:'building',fields:[sourceField('Projects'),{key:'columns',label:'Columns',type:'select',options:[['2','2'],['3','3'],['4','4']]},{key:'items',label:'My projects',type:'list',fields:[{key:'image',label:'Image',type:'image'},{key:'title',label:'Title',type:'text'},{key:'text',label:'Summary',type:'textarea'},{key:'href',label:'Link',type:'url'}]}],defaults:{source:'site',columns:'3',items:[]}},
 {type:'team',label:'Team profiles',category:'Landshop',icon:'users',fields:[sourceField('Team'),{key:'columns',label:'Columns',type:'select',options:[['2','2'],['3','3'],['4','4']]},{key:'items',label:'My people',type:'list',fields:[{key:'photo',label:'Photo',type:'image'},{key:'name',label:'Name',type:'text'},{key:'role',label:'Role',type:'text'},{key:'bio',label:'Bio',type:'textarea'},{key:'linkedin',label:'LinkedIn',type:'url'}]}],defaults:{source:'site',columns:'4',items:[]}},
 {type:'stats',label:'Statistics',category:'Advanced',icon:'chart',fields:[{key:'items',label:'Figures',type:'list',fields:[{key:'value',label:'Figure',type:'text'},{key:'label',label:'Label',type:'text'}]},{key:'countUp',label:'Count up when shown',type:'toggle'}],defaults:{countUp:true,items:[{value:'8',label:'States'},{value:'1,200+',label:'Plots allocated'},{value:'10 yrs',label:'Longest payment plan'}]}},
 {type:'pricing',label:'Pricing',category:'Advanced',icon:'wallet',fields:[{key:'plans',label:'Plans',type:'list',fields:[{key:'name',label:'Name',type:'text'},{key:'price',label:'Price',type:'text'},{key:'period',label:'Period',type:'text'},{key:'features',label:'Features (one per line)',type:'textarea'},{key:'buttonLabel',label:'Button label',type:'text'},{key:'href',label:'Button link',type:'url'},{key:'highlight',label:'Highlight this plan',type:'toggle'}]}],defaults:{plans:[{name:'Develop',price:'Outright or instalments',period:'up to 10 years',features:'Land or homes\nVerified title\nFlexible plan',buttonLabel:'Start Develop',href:'/develop',highlight:false},{name:'Incubate',price:'Invest from ₦1m',period:'per slot',features:'Shared appreciation\nQuarterly updates',buttonLabel:'Start Incubate',href:'/incubate',highlight:true}]}},
 {type:'cta',label:'Call to action',category:'Advanced',icon:'arrow',fields:[{key:'title',label:'Title',type:'text'},{key:'text',label:'Text',type:'textarea'},{key:'buttonLabel',label:'Button label',type:'text'},{key:'href',label:'Button link',type:'url'},{key:'secondaryLabel',label:'Second button label',type:'text'},{key:'secondaryHref',label:'Second button link',type:'url'}],defaults:{title:'Ready to own your home?',text:'Talk to a Landshop adviser today.',buttonLabel:'Get Started',href:'/contact',secondaryLabel:'',secondaryHref:''},defaultStyle:{desktop:{default:{'background-image':'linear-gradient(135deg, #073f34 0%, #2ba47a 100%)',color:'#ffffff','padding-top':'56px','padding-bottom':'56px','padding-left':'48px','padding-right':'48px','border-top-left-radius':'20px','border-top-right-radius':'20px','border-bottom-right-radius':'20px','border-bottom-left-radius':'20px'}}}},
 {type:'accordion',label:'Accordion / FAQ',category:'Advanced',icon:'help',fields:[{key:'source',label:'Questions',type:'select',options:[['custom','My own items below'],['develop','Website FAQ: Develop'],['incubate','Website FAQ: Incubate'],['grow','Website FAQ: Grow'],['cms','FAQ collection (CMS)']]},{key:'items',label:'Items',type:'list',fields:[{key:'title',label:'Question',type:'text'},{key:'body',label:'Answer',type:'textarea'}]},{key:'openFirst',label:'Open the first item',type:'toggle'}],defaults:{source:'custom',openFirst:true,items:[{title:'How do I start?',body:'Choose a product and complete the short application.'},{title:'Can I pay in instalments?',body:'Yes, Develop plans run for up to 10 years.'}]}},
 {type:'tabs',label:'Tabs',category:'Advanced',icon:'grid',fields:[{key:'items',label:'Tabs',type:'list',fields:[{key:'title',label:'Tab name',type:'text'},{key:'body',label:'Content',type:'textarea'}]}],defaults:{items:[{title:'Develop',body:'Buy land or homes outright or in instalments.'},{title:'Incubate',body:'Invest in development and share appreciation.'},{title:'Grow',body:'Save towards your home with Grow.'}]}},
 {type:'popup',label:'Pop-up',category:'Advanced',icon:'sparkles',fields:[{key:'triggerLabel',label:'Button that opens it',type:'text'},{key:'openOnLoad',label:'Also open once after (seconds, 0 = never)',type:'number',min:0,max:120},{key:'title',label:'Title',type:'text'},{key:'body',label:'Text',type:'textarea'},{key:'image',label:'Image',type:'image'},{key:'buttonLabel',label:'Button label',type:'text'},{key:'href',label:'Button link',type:'url'}],defaults:{triggerLabel:'See the offer',openOnLoad:0,title:'Seasonal offer',body:'Speak to us about this month’s offer.',image:'',buttonLabel:'Get Started',href:'/contact'}},
 {type:'map',label:'Map',category:'Advanced',icon:'pin',fields:[{key:'lat',label:'Latitude',type:'number',min:-90,max:90},{key:'lng',label:'Longitude',type:'number',min:-180,max:180},{key:'zoom',label:'Zoom',type:'number',min:3,max:18},{key:'label',label:'Place name',type:'text'}],defaults:{lat:6.4386,lng:3.5326,zoom:14,label:'Landshop, Lekki, Lagos'},defaultStyle:{desktop:{default:{width:'100%',height:'360px'}}}},
 {type:'social',label:'Social links',category:'Advanced',icon:'share',fields:[{key:'shape',label:'Shape',type:'select',options:[['circle','Circles'],['square','Squares'],['plain','Plain']]}],defaults:{shape:'circle'}},
 {type:'formLauncher',label:'Application forms',category:'Landshop',icon:'document',fields:[{key:'title',label:'Title',type:'text'},{key:'forms',label:'Forms',type:'list',fields:[{key:'slug',label:'Form',type:'select',options:portalForms},{key:'label',label:'Card title',type:'text'},{key:'text',label:'Card text',type:'textarea'}]}],defaults:{title:'Start your application',forms:[{slug:'develop',label:'Develop',text:'Buy land or a home.'},{slug:'incubate',label:'Incubate',text:'Invest in a development.'},{slug:'grow',label:'Grow',text:'Save towards your home.'}]}},
 {type:'contactBlock',label:'Contact and enquiry',category:'Landshop',icon:'phone',fields:[{key:'title',label:'Title',type:'text'},{key:'phone',label:'Phone',type:'text'},{key:'email',label:'Email',type:'text'},{key:'address',label:'Address',type:'textarea'},{key:'buttonLabel',label:'Button label',type:'text'}],defaults:{title:'Talk to Landshop',phone:'+234 916 997 3359',email:'care@landshopnigeria.com',address:'Lekki, Lagos, Nigeria',buttonLabel:'Contact Us'}},
 {type:'roadmap',label:'Project roadmap',category:'Landshop',icon:'calendar',fields:[{key:'steps',label:'Milestones',type:'list',fields:[{key:'title',label:'Milestone',type:'text'},{key:'date',label:'Date',type:'text'},{key:'text',label:'Detail',type:'textarea'},{key:'status',label:'Status',type:'select',options:[['done','Done'],['current','In progress'],['next','Planned']]}]}],defaults:{steps:[{title:'Land acquired',date:'2024',text:'Title verified.',status:'done'},{title:'Infrastructure',date:'2025',text:'Roads and drainage.',status:'current'},{title:'Allocation',date:'2026',text:'Plots handed over.',status:'next'}]}},
 {type:'propertySearch',label:'Property search',category:'Landshop',icon:'search',fields:[{key:'placeholder',label:'Placeholder',type:'text'},{key:'buttonLabel',label:'Button label',type:'text'}],defaults:{placeholder:'Search estates, locations or products',buttonLabel:'Search'}},
 {type:'investment',label:'Investment information',category:'Landshop',icon:'chart',fields:[{key:'title',label:'Title',type:'text'},{key:'text',label:'Text',type:'textarea'},{key:'items',label:'Key facts',type:'list',fields:[{key:'label',label:'Label',type:'text'},{key:'value',label:'Value',type:'text'}]},{key:'note',label:'Small print',type:'textarea'}],defaults:{title:'Why invest with Landshop',text:'Clear structures and verified land.',items:[{label:'Minimum',value:'₦1,000,000'},{label:'Term',value:'12–36 months'}],note:'Returns are not guaranteed. Read the terms before investing.'}},
 {type:'mortgageCalculator',label:'Mortgage calculator',category:'Landshop',icon:'calculator',fields:[{key:'title',label:'Title',type:'text'},{key:'price',label:'Default price (₦)',type:'number',min:0,max:10000000000},{key:'deposit',label:'Default deposit (%)',type:'number',min:0,max:95},{key:'rate',label:'Default interest (%)',type:'number',min:0,max:60},{key:'years',label:'Default years',type:'number',min:1,max:30}],defaults:{title:'Estimate your monthly payment',price:25000000,deposit:30,rate:12,years:15}},
 {type:'referral',label:'Referral section',category:'Landshop',icon:'share',fields:[{key:'title',label:'Title',type:'text'},{key:'text',label:'Text',type:'textarea'},{key:'buttonLabel',label:'Button label',type:'text'}],defaults:{title:'Refer a friend, earn rewards',text:'Share your link from your Landshop dashboard and earn when friends invest.',buttonLabel:'Become a realtor'}},
 {type:'realtors',label:'Realtor profiles',category:'Landshop',icon:'user',fields:[{key:'items',label:'Realtors',type:'list',fields:[{key:'photo',label:'Photo',type:'image'},{key:'name',label:'Name',type:'text'},{key:'area',label:'Area',type:'text'},{key:'phone',label:'Phone',type:'text'}]}],defaults:{items:[]}},
];
export const blockMap:Record<string,BlockDef>=Object.fromEntries(blocks.map(b=>[b.type,b]));
export function blockDefaults(type:string){return JSON.parse(JSON.stringify(blockMap[type]?.defaults||{}))}
export function createNode(type:string):StudioNode{
 const def=blockMap[type];if(!def)throw Error('Unknown block '+type);
 return {id:newId(),type,props:blockDefaults(type),...(def.defaultStyle?{style:JSON.parse(JSON.stringify(def.defaultStyle))}:{}),...(def.container?{children:def.defaultChildren?def.defaultChildren():[]}:{})};
}

/* ---------- Validation ---------- */
import {safeLink,safeMedia,youTubeId} from './safety';
export {safeLink,safeMedia,youTubeId};
const safeVideo=(v:unknown)=>typeof v==='string'&&(safeMedia(v)||youTubeId(v)!==null);

function cleanValue(f:Field,v:unknown):unknown{
 switch(f.type){
  case 'text':case 'textarea':case 'color':return typeof v==='string'?v.slice(0,f.type==='textarea'?5000:500):'';
  case 'url':return safeLink(v)?v:'';
  case 'image':return safeMedia(v)?v:'';
  case 'video':return safeVideo(v)?v:'';
  case 'icon':return typeof v==='string'&&iconNames.includes(v)?v:'';
  case 'select':return f.options?.some(o=>o[0]===v)?v:f.options?.[0]?.[0]??'';
  case 'number':{const n=typeof v==='number'?v:Number(v);if(!isFinite(n))return f.min??0;return Math.max(f.min??-1e12,Math.min(f.max??1e12,n))}
  case 'toggle':return v===true;
  case 'richtext':return cleanRichText(v as RichDoc);
  case 'list':return Array.isArray(v)?v.slice(0,f.max_items||60).map(item=>{const o:Record<string,unknown>={};for(const sf of f.fields||[])o[sf.key]=cleanValue(sf,(item as Record<string,unknown>)?.[sf.key]);return o}):[];
 }
}
export function cleanProps(type:string,props:unknown){
 const def=blockMap[type];const out:Record<string,unknown>={};if(!def)return out;
 const src=(props&&typeof props==='object'?props:{}) as Record<string,unknown>;
 for(const f of def.fields)out[f.key]=cleanValue(f,f.key in src?src[f.key]:def.defaults[f.key]);
 return out;
}
const NODE_ID=/^[a-z0-9]{4,24}$/;
/** Returns a cleaned copy of a tree; unknown blocks, bad ids and unsafe values are dropped. */
export function cleanTree(nodes:unknown,depth=0,seen=new Set<string>()):StudioNode[]{
 if(!Array.isArray(nodes)||depth>14)return [];
 const out:StudioNode[]=[];
 for(const raw of nodes.slice(0,400)){
  if(!raw||typeof raw!=='object')continue;const n=raw as StudioNode;
  if(!blockMap[n.type]||typeof n.id!=='string'||!NODE_ID.test(n.id)||seen.has(n.id))continue;seen.add(n.id);
  const def=blockMap[n.type];
  const node:StudioNode={id:n.id,type:n.type,props:cleanProps(n.type,n.props)};
  if(typeof n.name==='string'&&n.name.trim())node.name=n.name.slice(0,80);
  const style=cleanStyleMap(n.style);if(Object.keys(style).length)node.style=style;
  if(n.hidden&&typeof n.hidden==='object'){const h:Partial<Record<Breakpoint,boolean>>={};for(const bp of breakpoints)if((n.hidden as Record<string,unknown>)[bp]===true)h[bp]=true;if(Object.keys(h).length)node.hidden=h}
  if(n.locked===true)node.locked=true;
  const anim=cleanAnimation(n.animation);if(anim)node.animation=anim;
  if(n.effects&&typeof n.effects==='object'){const e:Effects={};for(const k of ['imageZoom','hoverLift','underlineLinks'] as const)if((n.effects as Effects)[k]===true)e[k]=true;if(Object.keys(e).length)node.effects=e}
  if(typeof n.globalRef==='string'&&/^[0-9a-f-]{36}$/.test(n.globalRef))node.globalRef=n.globalRef;
  if(def.container){let kids=cleanTree(n.children,depth+1,seen);if(def.accepts)kids=kids.filter(k=>def.accepts!.includes(k.type));else kids=kids.filter(k=>k.type!=='column');node.children=kids}
  out.push(node);
 }
 return out;
}
export function cleanSeo(s:unknown):SeoFields{
 const x=(s&&typeof s==='object'?s:{}) as Record<string,unknown>;const out:SeoFields={};
 if(typeof x.title==='string')out.title=x.title.slice(0,70);
 if(typeof x.description==='string')out.description=x.description.slice(0,170);
 if(safeMedia(x.ogImage)&&x.ogImage)out.ogImage=x.ogImage as string;
 if(safeLink(x.canonical)&&x.canonical)out.canonical=x.canonical as string;
 if(x.noindex===true)out.noindex=true;
 return out;
}
/** Routes a Studio page may use: not reserved and not already a coded page. */
export function studioRoute(route:string){return /^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,3}$/.test(route)&&!/^\/(api|auth|staff|admin|dashboard|sign|reset|account|newsletter|_next)(\/|$)/.test(route)}

/* ---------- Tree helpers (pure) ---------- */
export function walk(nodes:StudioNode[],fn:(n:StudioNode,parent:StudioNode|null,index:number)=>void,parent:StudioNode|null=null){nodes.forEach((n,i)=>{fn(n,parent,i);if(n.children)walk(n.children,fn,n)})}
export function findNode(nodes:StudioNode[],id:string):StudioNode|null{let f:StudioNode|null=null;walk(nodes,n=>{if(n.id===id)f=n});return f}
export function findParent(nodes:StudioNode[],id:string):{parent:StudioNode|null;index:number}|null{let r:{parent:StudioNode|null;index:number}|null=null;walk(nodes,(n,p,i)=>{if(n.id===id)r={parent:p,index:i}});return r}
export function pathTo(nodes:StudioNode[],id:string):StudioNode[]{const out:StudioNode[]=[];const go=(list:StudioNode[]):boolean=>{for(const n of list){out.push(n);if(n.id===id||(n.children&&go(n.children)))return true;out.pop()}return false};go(nodes);return out}
const clone=<T,>(x:T):T=>JSON.parse(JSON.stringify(x));
export function mapTree(nodes:StudioNode[],id:string,fn:(n:StudioNode)=>StudioNode):StudioNode[]{return nodes.map(n=>n.id===id?fn(n):n.children?{...n,children:mapTree(n.children,id,fn)}:n)}
export function removeNode(nodes:StudioNode[],id:string):StudioNode[]{return nodes.filter(n=>n.id!==id).map(n=>n.children?{...n,children:removeNode(n.children,id)}:n)}
export function canContain(parent:StudioNode|null,child:StudioNode){if(!parent)return child.type!=='column';const def=blockMap[parent.type];if(!def?.container)return false;return def.accepts?def.accepts.includes(child.type):child.type!=='column'}
/** Inserts `node` into `parentId` (null = top level) at `index`. */
export function insertNode(nodes:StudioNode[],parentId:string|null,index:number,node:StudioNode):StudioNode[]{
 if(parentId===null){const c=[...nodes];c.splice(Math.max(0,Math.min(index,c.length)),0,node);return c}
 return nodes.map(n=>{if(n.id===parentId){const c=[...(n.children||[])];c.splice(Math.max(0,Math.min(index,c.length)),0,node);return {...n,children:c}}return n.children?{...n,children:insertNode(n.children,parentId,index,node)}:n});
}
export function isDescendant(nodes:StudioNode[],ancestorId:string,id:string){const a=findNode(nodes,ancestorId);return a?!!findNode(a.children||[],id):false}
export function moveNode(nodes:StudioNode[],id:string,parentId:string|null,index:number):StudioNode[]{
 if(id===parentId||(parentId&&isDescendant(nodes,id,parentId)))return nodes;
 const node=findNode(nodes,id);if(!node)return nodes;const from=findParent(nodes,id)!;
 const parent=parentId?findNode(nodes,parentId):null;if(parentId&&!parent)return nodes;if(!canContain(parent,node))return nodes;
 let target=index;if((from.parent?.id??null)===parentId&&from.index<index)target-=1;
 return insertNode(removeNode(nodes,id),parentId,target,node);
}
export function reId(node:StudioNode):StudioNode{const c=clone(node);const go=(n:StudioNode)=>{n.id=newId();n.children?.forEach(go)};go(c);return c}
export function duplicateNode(nodes:StudioNode[],id:string):{tree:StudioNode[];newId:string|null}{
 const node=findNode(nodes,id);const loc=findParent(nodes,id);if(!node||!loc)return {tree:nodes,newId:null};
 const copy=reId(node);if(copy.name)copy.name=copy.name+' copy';
 return {tree:insertNode(nodes,loc.parent?.id??null,loc.index+1,copy),newId:copy.id};
}
/** Wraps a node in a new container (group). */
export function groupNode(nodes:StudioNode[],id:string):{tree:StudioNode[];newId:string|null}{
 const node=findNode(nodes,id);const loc=findParent(nodes,id);if(!node||!loc||node.type==='column')return {tree:nodes,newId:null};
 const group=createNode('container');group.name='Group';group.children=[node];
 return {tree:insertNode(removeNode(nodes,id),loc.parent?.id??null,loc.index,group),newId:group.id};
}
/** Replaces a container with its children. */
export function ungroupNode(nodes:StudioNode[],id:string):StudioNode[]{
 const node=findNode(nodes,id);const loc=findParent(nodes,id);if(!node||!loc||!node.children||!['container','section'].includes(node.type))return nodes;
 let t=removeNode(nodes,id);node.children.filter(k=>canContain(loc.parent,k)).forEach((k,i)=>{t=insertNode(t,loc.parent?.id??null,loc.index+i,k)});return t;
}
/** Splits a columns block into one more column, or a single block into two columns. */
export function splitColumns(nodes:StudioNode[],id:string,count:number):StudioNode[]{
 return mapTree(nodes,id,n=>{if(n.type!=='columns')return n;const kids=[...(n.children||[])];while(kids.length<count)kids.push(createNode('column'));
  // Merging: extra columns' content moves into the last kept column.
  if(kids.length>count){const extra=kids.splice(count);const last={...kids[count-1],children:[...(kids[count-1].children||[]),...extra.flatMap(c=>c.children||[])]};kids[count-1]=last}
  const style=clone(n.style||{});style.desktop={...style.desktop,default:{...style.desktop?.default,'grid-template-columns':'repeat('+count+', minmax(0, 1fr))'}};
  return {...n,props:{...n.props,count:String(count)},style,children:kids}});
}
export function countNodes(nodes:StudioNode[]){let c=0;walk(nodes,()=>{c++});return c}
