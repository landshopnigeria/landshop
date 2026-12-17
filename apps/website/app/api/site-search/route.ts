import {NextRequest,NextResponse} from 'next/server';
import {solutionCards,socialProjects,companyLinks} from '../../../lib/social-housing';
import {guides} from '../../../lib/guides';

/** Header search pop-up (owner round 8): instant results from Landshop pages, projects and guides. */
type Hit={title:string;href:string;kind:string;text:string};
const pages:Hit[]=[
 {title:'Home',href:'/',kind:'Page',text:'Social housing for every Nigerian. Develop, Incubate, Grow.'},
 ...solutionCards.map(c=>({title:c.name,href:c.href,kind:'Solution',text:c.usp+' '+c.line})),
 ...companyLinks.map(c=>({title:c.title,href:c.href,kind:'Company',text:c.description})),
 {title:'Projects',href:'/projects',kind:'Page',text:'Houses and land you can own, by state.'},
 {title:'Loan calculator',href:'/loan-calculator',kind:'Tool',text:'See your down payment and monthly repayment.'},
 {title:'Insights',href:'/insights',kind:'Page',text:'Guides on buying land, homes and mortgages in Nigeria.'},
 {title:'Contact Us',href:'/contact',kind:'Page',text:'Call, email or visit Landshop. Partner with us.'},
 {title:'Become a realtor',href:'https://portal.landshopnigeria.com/?mode=signup',kind:'Page',text:'Join the Landshop realtor network.'}
];
const projects:Hit[]=socialProjects.map(p=>({title:p.name,href:'/projects/'+p.slug,kind:p.kind==='Land'?'Land':'House',text:p.location+', '+p.state+'. '+p.status+'.'}));
const articles:Hit[]=guides.map(g=>({title:g.title,href:'/insights/'+g.slug,kind:'Insight',text:g.summary}));
const all=[...pages,...projects,...articles].filter((h,i,list)=>list.findIndex(o=>o.href===h.href)===i);

export function GET(request:NextRequest){
 const q=(request.nextUrl.searchParams.get('q')||'').trim().toLowerCase().slice(0,90);
 if(q.length<2)return NextResponse.json([]);
 const words=q.split(/\s+/).filter(Boolean);
 const scored=all.map(h=>{const title=h.title.toLowerCase(),body=(h.kind+' '+h.text).toLowerCase();
  let score=0;for(const w of words){if(title.startsWith(w))score+=6;else if(title.includes(w))score+=4;else if(body.includes(w))score+=1;else return null}
  return {h,score}}).filter((x):x is {h:Hit;score:number}=>Boolean(x)).sort((a,b)=>b.score-a.score).slice(0,8).map(x=>x.h);
 return NextResponse.json(scored,{headers:{'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'https://portal.landshopnigeria.com',Vary:'Origin'}});
}
