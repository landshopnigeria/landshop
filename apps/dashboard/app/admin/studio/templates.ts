/** Built-in starting points. Saved designs (template documents) appear alongside them. */
import {createNode,type StudioNode} from '../../../../../packages/shared/studio/schema';
const set=(n:StudioNode,props:Record<string,unknown>={},children?:StudioNode[],extra:Partial<StudioNode>={})=>({...n,props:{...n.props,...props},...(children?{children}:{}),...extra});
const node=(type:string,props:Record<string,unknown>={},children?:StudioNode[],extra:Partial<StudioNode>={})=>set(createNode(type),props,children,extra);
function hero():StudioNode{return node('section',{},[node('columns',{count:'2'},[
  node('column',{},[node('badge',{label:'Landshop'}),node('heading',{text:'Own your home on the income you have today',level:'h1'}),node('paragraph',{text:'Verified estates, flexible payment plans and a team that walks with you from enquiry to keys.'}),node('button',{label:'Get Started',href:'/contact'})]),
  node('column',{},[node('image',{src:'/owner/2026/slider-01.webp',alt:'Landshop estate homes',loading:'eager'})])])],{name:'Hero',style:{desktop:{default:{'padding-top':'96px','padding-bottom':'96px','padding-left':'5%','padding-right':'5%','background-color':'#edf8f4'}},mobile:{default:{'padding-top':'56px','padding-bottom':'56px'}}}})}
function features():StudioNode{return node('section',{},[node('heading',{text:'Why families choose Landshop',level:'h2'}),node('columns',{count:'3'},['Verified titles','Flexible plans','Real support'].map((t,i)=>node('column',{},[node('icon',{name:['shield','wallet','headset'][i]}),node('heading',{text:t,level:'h3'}),node('paragraph',{text:'A short sentence that explains this benefit in plain words.'})])),{style:{desktop:{default:{display:'grid','grid-template-columns':'repeat(3, minmax(0, 1fr))','column-gap':'32px','row-gap':'32px'}}}})],{name:'Features'})}
function cta():StudioNode{return node('section',{},[node('cta')],{name:'Call to action'})}

const band={style:{desktop:{default:{'padding-top':'72px','padding-bottom':'72px','padding-left':'5%','padding-right':'5%'}},mobile:{default:{'padding-top':'44px','padding-bottom':'44px'}}}};
function split(reverse:boolean):StudioNode{const text=node('column',{},[node('heading',{text:'A home that grows with your family',level:'h2'}),node('paragraph',{text:'Explain one idea clearly: what it is, who it is for and what to do next.'}),node('list',{style:'check'}),node('button',{label:'Talk to us',href:'/contact'})]);
 const pic=node('column',{},[node('image',{src:'/owner/2026/slider-01.webp',alt:'Landshop estate homes'})]);
 return node('section',{},[node('columns',{count:'2'},reverse?[pic,text]:[text,pic])],{name:reverse?'Image and text':'Text and image',...band})}
const titled=(title:string,type:string,name:string,props:Record<string,unknown>={})=>node('section',{},[node('heading',{text:title,level:'h2'}),node(type,props)],{name,...band});
export type Template={id:string;name:string;description:string;build:()=>StudioNode[]};
export const builtInTemplates:Template[]=[
 {id:'blank',name:'Blank page',description:'An empty section to start from.',build:()=>[node('section',{},[node('heading',{text:'New page',level:'h1'})])]},
 {id:'landing',name:'Landing page',description:'Hero, benefits, projects, testimonials and a call to action.',build:()=>[hero(),features(),node('section',{},[node('heading',{text:'Our projects'}),node('projectCards')],{name:'Projects'}),node('section',{},[node('heading',{text:'What our customers say'}),node('testimonials')],{name:'Testimonials',style:{desktop:{default:{'background-color':'#edf8f4','padding-top':'80px','padding-bottom':'80px','padding-left':'5%','padding-right':'5%'}}}}),cta()]},
 {id:'project',name:'Project page',description:'Gallery, key facts, roadmap, map and enquiry.',build:()=>[hero(),node('section',{},[node('heading',{text:'Gallery'}),node('gallery')],{name:'Gallery'}),node('section',{},[node('columns',{count:'2'},[node('column',{},[node('investment')]),node('column',{},[node('roadmap')])])],{name:'Facts and roadmap'}),node('section',{},[node('map')],{name:'Location'}),node('section',{},[node('contactBlock')],{name:'Enquiry'})]},
 {id:'campaign',name:'Campaign / offer',description:'Offer hero, pricing, FAQ and a pop-up.',build:()=>[hero(),node('section',{},[node('heading',{text:'Choose a plan'}),node('pricing')],{name:'Pricing'}),node('section',{},[node('heading',{text:'Questions'}),node('accordion')],{name:'FAQ'}),node('section',{},[node('popup')],{name:'Offer pop-up'})]},
 {id:'calculator',name:'Calculator page',description:'Mortgage calculator with explanation and forms.',build:()=>[node('section',{},[node('heading',{text:'Plan your monthly payment',level:'h1'}),node('mortgageCalculator')],{name:'Calculator'}),node('section',{},[node('formLauncher')],{name:'Applications'})]},

 {id:'about',name:'About / company page',description:'Story, values, statistics, team and contact.',build:()=>[node('section',{},[node('heading',{text:'About Landshop',level:'h1'}),node('paragraph',{text:'Tell the story in two or three sentences: why the company exists and who it serves.'})],{name:'Intro',...band}),split(false),node('section',{},[node('stats')],{name:'Statistics',style:{desktop:{default:{'background-color':'#073f34',color:'#ffffff','padding-top':'56px','padding-bottom':'56px','padding-left':'5%','padding-right':'5%'}}}}),titled('Meet the team','team','Team'),node('section',{},[node('cta')],{name:'Call to action'})]},
 {id:'launch',name:'Event / launch',description:'Launch hero, video, roadmap, FAQ and a sign-up pop-up.',build:()=>[hero(),titled('See it for yourself','video','Video'),titled('What happens next','roadmap','Roadmap'),titled('Questions','accordion','FAQ'),node('section',{},[node('popup')],{name:'Sign-up pop-up'})]},
 {id:'thanks',name:'Thank-you page',description:'Confirmation message with next steps and links.',build:()=>[node('section',{},[node('icon',{name:'check',size:56}),node('heading',{text:'Thank you, we have your request',level:'h1'}),node('paragraph',{text:'A Landshop adviser will contact you within one working day. While you wait, explore our projects.'}),node('button',{label:'See our projects',href:'/projects'})],{name:'Thank you',style:{desktop:{default:{'padding-top':'120px','padding-bottom':'120px','padding-left':'5%','padding-right':'5%','text-align':'center','align-items':'center',display:'flex','flex-direction':'column','row-gap':'16px'}}}})]},
];
export const sectionPresets:{name:string;build:()=>StudioNode}[]=[{name:'Hero with image',build:hero},{name:'Three benefits',build:features},{name:'Call to action',build:cta},
 {name:'FAQ',build:()=>node('section',{},[node('heading',{text:'Frequently asked questions'}),node('accordion')],{name:'FAQ'})},
 {name:'Statistics band',build:()=>node('section',{},[node('stats')],{name:'Statistics',style:{desktop:{default:{'background-color':'#073f34',color:'#ffffff','padding-top':'56px','padding-bottom':'56px','padding-left':'5%','padding-right':'5%'}}}})},
 {name:'Team',build:()=>node('section',{},[node('heading',{text:'Meet the team'}),node('team')],{name:'Team'})},
 {name:'Property listings',build:()=>node('section',{},[node('heading',{text:'Available now'}),node('propertyCards')],{name:'Properties'})},
 {name:'Application forms',build:()=>node('section',{},[node('formLauncher')],{name:'Applications'})},
 {name:'Text and image',build:()=>split(false)},
 {name:'Image and text',build:()=>split(true)},
 {name:'Testimonials',build:()=>titled('What our customers say','testimonials','Testimonials')},
 {name:'Photo gallery',build:()=>titled('Gallery','gallery','Gallery')},
 {name:'Image slider',build:()=>node('section',{},[node('slider')],{name:'Slider',...band})},
 {name:'Video',build:()=>titled('Take a tour','video','Video')},
 {name:'Pricing plans',build:()=>titled('Choose a plan','pricing','Pricing')},
 {name:'Project roadmap',build:()=>titled('Project timeline','roadmap','Roadmap')},
 {name:'Mortgage calculator',build:()=>node('section',{},[node('mortgageCalculator')],{name:'Calculator',...band})},
 {name:'Contact and enquiry',build:()=>node('section',{},[node('contactBlock')],{name:'Contact',...band})},
 {name:'Projects',build:()=>titled('Our projects','projectCards','Projects')},
 {name:'Map',build:()=>titled('Find us','map','Map')},
];
