/** Built-in starting points. Saved designs (template documents) appear alongside them. */
import {createNode,type StudioNode} from '../../../../../packages/shared/studio/schema';
const set=(n:StudioNode,props:Record<string,unknown>={},children?:StudioNode[],extra:Partial<StudioNode>={})=>({...n,props:{...n.props,...props},...(children?{children}:{}),...extra});
const node=(type:string,props:Record<string,unknown>={},children?:StudioNode[],extra:Partial<StudioNode>={})=>set(createNode(type),props,children,extra);
function hero():StudioNode{return node('section',{},[node('columns',{count:'2'},[
  node('column',{},[node('badge',{label:'Landshop'}),node('heading',{text:'Own your home on the income you have today',level:'h1'}),node('paragraph',{text:'Verified estates, flexible payment plans and a team that walks with you from enquiry to keys.'}),node('button',{label:'Get Started',href:'/contact'})]),
  node('column',{},[node('image',{src:'/owner/2026/slider-01.webp',alt:'Landshop estate homes',loading:'eager'})])])],{name:'Hero',style:{desktop:{default:{'padding-top':'96px','padding-bottom':'96px','padding-left':'5%','padding-right':'5%','background-color':'#edf8f4'}},mobile:{default:{'padding-top':'56px','padding-bottom':'56px'}}}})}
function features():StudioNode{return node('section',{},[node('heading',{text:'Why families choose Landshop',level:'h2'}),node('columns',{count:'3'},['Verified titles','Flexible plans','Real support'].map((t,i)=>node('column',{},[node('icon',{name:['shield','wallet','headset'][i]}),node('heading',{text:t,level:'h3'}),node('paragraph',{text:'A short sentence that explains this benefit in plain words.'})])),{style:{desktop:{default:{display:'grid','grid-template-columns':'repeat(3, minmax(0, 1fr))','column-gap':'32px','row-gap':'32px'}}}})],{name:'Features'})}
function cta():StudioNode{return node('section',{},[node('cta')],{name:'Call to action'})}
export type Template={id:string;name:string;description:string;build:()=>StudioNode[]};
export const builtInTemplates:Template[]=[
 {id:'blank',name:'Blank page',description:'An empty section to start from.',build:()=>[node('section',{},[node('heading',{text:'New page',level:'h1'})])]},
 {id:'landing',name:'Landing page',description:'Hero, benefits, projects, testimonials and a call to action.',build:()=>[hero(),features(),node('section',{},[node('heading',{text:'Our projects'}),node('projectCards')],{name:'Projects'}),node('section',{},[node('heading',{text:'What our customers say'}),node('testimonials')],{name:'Testimonials',style:{desktop:{default:{'background-color':'#edf8f4','padding-top':'80px','padding-bottom':'80px','padding-left':'5%','padding-right':'5%'}}}}),cta()]},
 {id:'project',name:'Project page',description:'Gallery, key facts, roadmap, map and enquiry.',build:()=>[hero(),node('section',{},[node('heading',{text:'Gallery'}),node('gallery')],{name:'Gallery'}),node('section',{},[node('columns',{count:'2'},[node('column',{},[node('investment')]),node('column',{},[node('roadmap')])])],{name:'Facts and roadmap'}),node('section',{},[node('map')],{name:'Location'}),node('section',{},[node('contactBlock')],{name:'Enquiry'})]},
 {id:'campaign',name:'Campaign / offer',description:'Offer hero, pricing, FAQ and a pop-up.',build:()=>[hero(),node('section',{},[node('heading',{text:'Choose a plan'}),node('pricing')],{name:'Pricing'}),node('section',{},[node('heading',{text:'Questions'}),node('accordion')],{name:'FAQ'}),node('section',{},[node('popup')],{name:'Offer pop-up'})]},
 {id:'calculator',name:'Calculator page',description:'Mortgage calculator with explanation and forms.',build:()=>[node('section',{},[node('heading',{text:'Plan your monthly payment',level:'h1'}),node('mortgageCalculator')],{name:'Calculator'}),node('section',{},[node('formLauncher')],{name:'Applications'})]},
];
export const sectionPresets:{name:string;build:()=>StudioNode}[]=[{name:'Hero with image',build:hero},{name:'Three benefits',build:features},{name:'Call to action',build:cta},
 {name:'FAQ',build:()=>node('section',{},[node('heading',{text:'Frequently asked questions'}),node('accordion')],{name:'FAQ'})},
 {name:'Statistics band',build:()=>node('section',{},[node('stats')],{name:'Statistics',style:{desktop:{default:{'background-color':'#073f34',color:'#ffffff','padding-top':'56px','padding-bottom':'56px','padding-left':'5%','padding-right':'5%'}}}})},
 {name:'Team',build:()=>node('section',{},[node('heading',{text:'Meet the team'}),node('team')],{name:'Team'})},
 {name:'Property listings',build:()=>node('section',{},[node('heading',{text:'Available now'}),node('propertyCards')],{name:'Properties'})},
 {name:'Application forms',build:()=>node('section',{},[node('formLauncher')],{name:'Applications'})},
];
