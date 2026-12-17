import {renderToString} from 'react-dom/server';
import StudioRenderer from '/home/user/landshop/packages/shared/studio/Renderer';
import {cleanTree} from '/home/user/landshop/packages/shared/studio/schema';
import {styleProperties,safeStyleValue} from '/home/user/landshop/packages/shared/studio/styles';
import {builtInTemplates} from '/home/user/landshop/apps/dashboard/app/admin/studio/templates';
import fs from 'fs';
const r:[string,boolean,string?][]=[];const ok=(n:string,c:boolean,x='')=>r.push([n,c,x]);
for(const t of builtInTemplates){const tree=t.build();const html=renderToString(<StudioRenderer tree={tree} trusted/>);ok('template renders: '+t.name,html.length>500&&!html.includes('undefined'),String(html.length))}
const evil=cleanTree([{id:'abcd1234',type:'heading',props:{text:'<img src=x onerror=alert(1)>',href:'javascript:alert(1)'}},{id:'abcd1235',type:'button',props:{label:'Go',href:'javascript:alert(1)'}},{id:'abcd1236',type:'script',props:{}},{id:'abcd1237',type:'image',props:{src:'https://evil.example/x.png'}}]);
const html=renderToString(<StudioRenderer tree={evil}/>);
ok('unknown block type dropped',!evil.some(n=>n.type==='script'));
ok('javascript: links never rendered',!html.includes('javascript:'));
ok('markup in text is escaped',!html.includes('<img src=x'));
ok('outside image host refused',!html.includes('evil.example'));
ok('style injection refused',!safeStyleValue('color','red;}body{display:none')&&!safeStyleValue('background-image','url(https://evil.example/a.png)')&&safeStyleValue('background-image','linear-gradient(90deg, #073f34 0%, #2ba47a 100%)'));
const sql=fs.readFileSync('/home/user/landshop/supabase/migrations/20261217140000_landshop_visual_studio.sql','utf8');
const missing=[...styleProperties].filter(p=>!sql.includes("'"+p+"'"));ok('every TS style property is in the SQL whitelist',missing.length===0,missing.join(','));
for(const x of r)console.log(x[1]?'PASS':'FAIL',x[0],x[2]||'');console.log(r.filter(x=>x[1]).length+'/'+r.length+' passed');
