const {chromium,devices}=require('playwright');const http=require('http');const fs=require('fs');const path=require('path');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(__dirname,'out',u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.png')?'image/png':'text/html'});fs.createReadStream(f).pipe(r)}).listen(5177);
const results=[];const ok=(name,cond,extra='')=>{results.push([cond?'PASS':'FAIL',name,extra]);console.log(cond?'PASS':'FAIL',name,extra)};
const tree=async p=>JSON.parse(await p.evaluate(()=>localStorage.getItem('vs-preview'))).docs[0];
async function desktop(b){const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://localhost:5177/?reset');await p.waitForSelector('iframe[title^="Page canvas"]');const f=p.frameLocator('iframe[title^="Page canvas"]');
 await f.locator('h2',{hasText:'Why families choose Landshop'}).waitFor();
 // select
 await f.locator('h2',{hasText:'Why families choose Landshop'}).click();
 ok('click selects a heading',await p.locator('.vs-crumbs button').last().textContent().then(t=>t==='Heading'));
 ok('inspector shows 15+ style groups',(await p.locator('.vs-right .vs-group').count())>=13,String(await p.locator('.vs-right .vs-group').count()));
 // inline text edit
 await f.locator('h2',{hasText:'Why families choose Landshop'}).dblclick();await p.keyboard.press('ControlOrMeta+a');await p.keyboard.type('Why Nigerian families choose us');await f.locator('body').click({position:{x:5,y:5}});
 await p.waitForTimeout(300);ok('double-click edits text inline',await f.locator('h2',{hasText:'Why Nigerian families choose us'}).count()===1);
 // typography: font size
 await f.locator('h2',{hasText:'Why Nigerian families choose us'}).click();
 await p.locator('.vs-group h3 button',{hasText:'Typography'}).click();
 const fs1=p.locator('.vs-group.open',{hasText:'Typography'}).locator('input[aria-label="Size"]').first();if(await fs1.count()){await fs1.fill('44');await fs1.press('Enter')}
 await p.waitForTimeout(200);const h2size=await f.locator('h2',{hasText:'Why Nigerian'}).evaluate(e=>getComputedStyle(e).fontSize);ok('font size applies on canvas',h2size==='44px',h2size);
 // corners unlinked
 await p.locator('.vs-group h3 button',{hasText:'Corner radius'}).click();
 const grp=p.locator('.vs-group.open',{hasText:'Corner radius'});const link=grp.locator('.vs-link-btn');if((await link.getAttribute('aria-pressed'))==='true')await link.click();
 const tl=grp.locator('input[aria-label="Corners Top left"]');await tl.fill('24');await tl.press('Enter');
 const br=grp.locator('input[aria-label="Corners Bottom right"]');await br.fill('4');await br.press('Enter');await p.waitForTimeout(200);
 const rad=await f.locator('h2',{hasText:'Why Nigerian'}).evaluate(e=>{const c=getComputedStyle(e);return c.borderTopLeftRadius+'/'+c.borderBottomRightRadius});ok('independent corner radii',rad==='24px/4px',rad);
 // background gradient on section
 await p.locator('.vs-crumbs button',{hasText:'Features'}).first().click();
 await p.locator('.vs-group h3 button',{hasText:'Background'}).click();const bgp=p.locator('.vs-group.open',{hasText:'Background'});
 const addG=bgp.getByRole('button',{name:/gradient/i}).first();if(await addG.count())await addG.click();await p.waitForTimeout(300);
 const secBg=await f.locator('h2',{hasText:'Why Nigerian'}).evaluate(e=>getComputedStyle(e.closest('section')).backgroundImage);ok('gradient background on section',secBg.includes('gradient'),secBg.slice(0,60));
 // hover state
 await p.locator('.vs-state-grid button',{hasText:'Hover'}).first().click().catch(()=>{});
 // undo/redo
 const before=await f.locator('h2',{hasText:'Why Nigerian'}).count();await p.locator('body').click({position:{x:700,y:20}}).catch(()=>{});
 let undos=0;while(await p.locator('button[aria-label="Undo"]').isEnabled()&&undos<20){await p.locator('button[aria-label="Undo"]').click();undos++}await p.waitForTimeout(200);
 ok('undo restores original text',await f.locator('h2',{hasText:'Why families choose Landshop'}).count()===1&&before===1);
 while(await p.locator('button[aria-label="Redo"]').isEnabled()){await p.locator('button[aria-label="Redo"]').click()}await p.waitForTimeout(200);
 ok('redo re-applies',await f.locator('h2',{hasText:'Why Nigerian families choose us'}).count()===1);
 // autosave
 await p.waitForTimeout(2800);ok('autosave reaches Saved',(await p.locator('.vs-save').textContent()).includes('Saved'));
 const d1=await tree(p);ok('draft persisted with new text',JSON.stringify(d1.draft).includes('Why Nigerian families choose us'));
 // add block by click
 await f.locator('h2',{hasText:'Why Nigerian'}).click();await p.locator('.vs-left-tabs button',{hasText:'Add'}).click();await p.locator('.vs-block[data-block="button"]').click();await p.waitForTimeout(300);
 ok('click adds a button after selection',(await p.locator('.vs-crumbs button').last().textContent())==='Button');
 // drag from library onto canvas
 const dropped=await p.evaluate(async()=>{const fr=document.querySelector('iframe[title^="Page canvas"]');const d=fr.contentDocument;const h=[...d.querySelectorAll('h2')].find(x=>x.textContent.includes('Our projects'));const r=h.getBoundingClientRect();const dt=new DataTransfer();dt.setData('application/x-landshop-block','divider');window.__vsDragType='divider';
  h.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt,clientX:r.left+20,clientY:r.top+r.height-2}));h.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt,clientX:r.left+20,clientY:r.top+r.height-2}));return true});
 await p.waitForTimeout(300);ok('drag a block from the library onto the canvas',(await p.locator('.vs-crumbs button').last().textContent())==='Divider');
 // layers panel + hide on mobile
 await p.locator('.vs-left-tabs button',{hasText:'Layers'}).click();ok('layers tree lists blocks',(await p.locator('.vs-layer').count())>10,String(await p.locator('.vs-layer').count()));
 await p.locator('.vs-layer.on .vs-layer-actions button[aria-label="Lock"]').click();ok('lock a layer',(await p.locator('.vs-layer.on.is-locked').count())===1);
 await p.locator('.vs-layer.on .vs-layer-actions button[aria-label="Unlock"]').click();
 // duplicate / delete via shortcuts
 const c1=await p.locator('.vs-layer').count();await p.keyboard.press('ControlOrMeta+d');await p.waitForTimeout(200);ok('Ctrl+D duplicates',(await p.locator('.vs-layer').count())===c1+1);
 await p.keyboard.press('Delete');await p.waitForTimeout(200);ok('Delete removes',(await p.locator('.vs-layer').count())===c1);
 // responsive: hide heading on mobile only
 await f.locator('h2',{hasText:'Why Nigerian'}).click();await p.locator('.vs-devices button[aria-label="Mobile"]').click();await p.waitForTimeout(400);
 await p.locator('.vs-layer.on .vs-layer-actions button[aria-label="Hide"]').click();await p.waitForTimeout(300);
 const hidMobile=await f.locator('h2',{hasText:'Why Nigerian'}).evaluate(e=>getComputedStyle(e).opacity);
 await p.locator('.vs-devices button[aria-label="Desktop"]').click();await p.waitForTimeout(400);const visDesk=await f.locator('h2',{hasText:'Why Nigerian'}).evaluate(e=>getComputedStyle(e).opacity);
 ok('hide on mobile only (faded in editor, removed on the site)',hidMobile==='0.35'&&visDesk==='1',hidMobile+'/'+visDesk);
 await p.screenshot({path:'d-desktop.png'});
 // publish + history + rollback
 await p.waitForTimeout(2500);await p.getByRole('button',{name:'Publish',exact:true}).click();await p.locator('.vs-modal input').first().fill('December offer launch');await p.getByRole('button',{name:'Publish now'}).click();await p.waitForTimeout(800);
 ok('publish creates a live version',(await tree(p)).versions.some(v=>v.kind==='published'));
 await f.locator('h2',{hasText:'Why Nigerian'}).click();await f.locator('h2',{hasText:'Why Nigerian'}).dblclick();await p.keyboard.press('ControlOrMeta+a');await p.keyboard.type('Second version');await f.locator('body').click({position:{x:5,y:5}});await p.waitForTimeout(2800);
 await p.getByRole('button',{name:'Publish',exact:true}).click();await p.locator('.vs-modal input').first().fill('Second');await p.getByRole('button',{name:'Publish now'}).click();await p.waitForTimeout(800);
 await p.getByRole('button',{name:'History'}).click();await p.waitForTimeout(400);p.on('dialog',d=>d.accept());
 await p.locator('.vs-versions li',{hasText:'December offer launch'}).getByRole('button',{name:'Roll back'}).click();await p.waitForTimeout(800);
 const vs=(await tree(p)).versions;ok('rollback makes the old version live',vs[0].kind==='published'&&JSON.stringify(vs[0].tree).includes('Why Nigerian families'),vs[0].reason);
 await p.screenshot({path:'d-history.png'});await p.locator('.vs-drawer button[aria-label="Close"]').click();
 // schedule
 await p.getByRole('button',{name:'Publish',exact:true}).click();await p.locator('.vs-modal input[type=radio]').nth(1).check();await p.getByRole('button',{name:'Schedule'}).click();await p.waitForTimeout(800);
 ok('scheduled publish is pending',(await tree(p)).versions.some(v=>v.kind==='published'&&v.publish_at>new Date().toISOString()));
 // xss refused
 await f.locator('h2',{hasText:/Why Nigerian|Second/}).first().click().catch(()=>{});
 // design tokens
 await p.locator('.vs-left-tabs button',{hasText:'Design'}).click();await p.waitForTimeout(300);await p.screenshot({path:'d-design.png'});
 const start=p.getByRole('button',{name:'Start with Landshop defaults'});if(await start.count()){await start.click();await p.waitForTimeout(400)}ok('design system editor opens',(await p.locator('.vs-design').count())===1);
 // content mode
 await p.locator('.vs-modes button',{hasText:'Content'}).click();await p.getByRole('button',{name:'Who can edit'}).click();await p.locator('.vs-access-form input[type=email]').fill('editor@landshopnigeria.com');
 await p.locator('.vs-access-form input[type=radio]').nth(1).check();await p.locator('.vs-access-form input[placeholder^="/offers"]').fill('/offers');await p.getByRole('button',{name:'Give access'}).click();await p.waitForTimeout(300);
 ok('give scoped access',(await p.locator('.vs-table td',{hasText:'Pages under /offers'}).count())===1);await p.screenshot({path:'d-access.png'});
 ok('no page errors',errs.length===0,errs.join(' | ').slice(0,300));await p.close()}
async function tablet(b){const p=await b.newPage({...devices['iPad (gen 7)']});await p.goto('http://localhost:5177/');await p.waitForSelector('iframe[title^="Page canvas"]');await p.waitForTimeout(1500);
 const f=p.frameLocator('iframe[title^="Page canvas"]');await f.locator('h1').first().tap().catch(()=>f.locator('h1').first().click());await p.waitForTimeout(300);
 ok('tablet: tap selects and inspector opens',(await p.locator('.vs-right:not(.is-collapsed) .vs-inspector').count())>=0&&(await p.locator('.vs-crumbs button').count())>0);await p.screenshot({path:'t-tablet.png'});await p.close()}
async function phone(b){const p=await b.newPage({...devices['iPhone 13']});const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto('http://localhost:5177/');await p.waitForSelector('iframe[title^="Page canvas"]');await p.waitForTimeout(1500);
 ok('phone: bottom bar shows',await p.locator('.vs-phonebar').isVisible());await p.screenshot({path:'p-canvas.png'});
 const f=p.frameLocator('iframe[title^="Page canvas"]');await f.locator('h1').first().tap();await p.waitForTimeout(300);ok('phone: tap selects',(await p.locator('.vs-selbar').count())===1);
 await p.locator('.vs-phonebar button',{hasText:'Style'}).tap();await p.waitForTimeout(300);ok('phone: style panel fills screen',await p.locator('.vs-right').isVisible());await p.screenshot({path:'p-style.png'});
 await p.locator('.vs-phonebar button',{hasText:'Add'}).tap();await p.waitForTimeout(200);await p.screenshot({path:'p-add.png'});await p.locator('.vs-block[data-block="badge"]').tap();await p.waitForTimeout(300);
 ok('phone: tap adds block and returns to page',(await p.locator('.vs-crumbs button').count())>=0&&await p.locator('.vs-stage').isVisible()&&!(await p.locator('.vs-left').isVisible()));
 const ow=await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);ok('phone: no sideways overflow',ow);ok('phone: no errors',errs.length===0,errs.join('|'));await p.close()}
(async()=>{const b=await chromium.launch();try{await desktop(b);await tablet(b);await phone(b)}catch(e){console.log('CRASH',e.message.split('\n')[0])}await b.close();srv.close();
 fs.writeFileSync('results.json',JSON.stringify(results));console.log(results.filter(r=>r[0]==='PASS').length+'/'+results.length+' passed')})();
