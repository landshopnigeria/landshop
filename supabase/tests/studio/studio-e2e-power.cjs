// Playwright checks for the 18 Dec 2026 editor speed features, against the same preview bundle as studio-e2e.cjs.
const {chromium}=require('playwright');const http=require('http');const fs=require('fs');const path=require('path');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(__dirname,'out',u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html'});fs.createReadStream(f).pipe(r)}).listen(5178);
let fails=0;const ok=(name,cond,extra='')=>{if(!cond)fails++;console.log(cond?'PASS':'FAIL',name,extra)};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://localhost:5178/?reset');await p.waitForSelector('iframe[title^="Page canvas"]');const f=p.frameLocator('iframe[title^="Page canvas"]');
 await f.locator('h2',{hasText:'Why families choose Landshop'}).waitFor();
 // quick finder adds a ready-made section
 const before=await f.locator('h2',{hasText:'Take a tour'}).count();
 await p.keyboard.press('ControlOrMeta+k');ok('Ctrl+K opens the quick finder',await p.locator('.vs-cmdk').isVisible());
 await p.keyboard.type('video section');await p.waitForTimeout(100);
 const first=await p.locator('.vs-cmdk-list [aria-selected="true"]').textContent();ok('finder ranks the Video section first',/Video/.test(first||''),first);
 await p.keyboard.press('Enter');await p.waitForTimeout(300);
 ok('Enter adds the section',await f.locator('h2',{hasText:'Take a tour'}).count()===before+1);
 // finder opens a layer
 await p.keyboard.press('ControlOrMeta+k');await p.keyboard.type('why families');await p.keyboard.press('Enter');await p.waitForTimeout(200);
 ok('finder selects a layer by its words',(await p.locator('.vs-crumbs button').last().textContent())==='Heading');
 // move with Alt+arrows
 const order=async()=>f.locator('body section h2').allTextContents();
 const o1=await order();await p.locator('.vs-crumbs button').first().click();await p.keyboard.press('Alt+ArrowDown');await p.waitForTimeout(200);const o2=await order();
 ok('Alt+Down moves the section down',JSON.stringify(o1)!==JSON.stringify(o2)&&o2.indexOf('Why families choose Landshop')>o1.indexOf('Why families choose Landshop'),o2.slice(0,4).join(' | '));
 await p.keyboard.press('ControlOrMeta+z');await p.waitForTimeout(200);ok('undo puts it back',JSON.stringify(await order())===JSON.stringify(o1));
 // find and replace
 await p.keyboard.press('ControlOrMeta+f');ok('Ctrl+F opens find and replace',await p.locator('.vs-findbar').isVisible());
 await p.locator('.vs-findbar input[aria-label="Find"]').fill('families');await p.waitForTimeout(100);
 const count=await p.locator('.vs-findbar [aria-live]').textContent();ok('find counts matches',/match/.test(count||''),count);
 await p.locator('.vs-findbar input[aria-label="Replace with"]').fill('homeowners');await p.locator('.vs-findbar button',{hasText:'Replace all'}).click();await p.waitForTimeout(300);
 ok('replace all changes the page',await f.locator('h2',{hasText:'Why homeowners choose Landshop'}).count()===1);
 await p.keyboard.press('Escape');
 // shortcuts sheet
 await f.locator('body').click({position:{x:3,y:3}});await p.keyboard.press('Escape');await p.locator('.vs-stage').click({position:{x:4,y:4}}).catch(()=>{});
 await p.keyboard.press('Shift+Slash');ok('? shows the shortcuts',await p.locator('.vs-keys').isVisible().catch(()=>false));
 await p.keyboard.press('Escape');await p.locator('.vs-modal button',{hasText:'Done'}).click().catch(()=>{});
 // device keys
 await p.keyboard.press('4');await p.waitForTimeout(150);ok('4 switches to phone width',await p.locator('.vs-width input').inputValue()==='390'||await p.locator('.vs-width input').inputValue()==='375',await p.locator('.vs-width input').inputValue());
 await p.keyboard.press('1');
 // on-this-computer backup
 await p.waitForTimeout(1800);
 const docId=await p.evaluate(()=>JSON.parse(localStorage.getItem('vs-preview')).docs[0].id);
 const rev=await p.evaluate(()=>JSON.parse(localStorage.getItem('vs-preview')).docs[0].draft_rev);
 const tree=await p.evaluate(()=>JSON.parse(localStorage.getItem('vs-preview')).docs[0].draft);
 const t2=JSON.parse(JSON.stringify(tree).replace('Why homeowners choose Landshop','Kept while offline'));
 await p.evaluate(([id,b])=>localStorage.setItem('vs-backup:'+id,JSON.stringify(b)),[docId,{rev,at:Date.now(),tree:t2,meta:{title:'December offer'}}]);
 await p.goto('http://localhost:5178/');await p.waitForSelector('.vs-banner--warn',{timeout:8000}).catch(()=>{});
 ok('unsaved changes are offered back after a reload',await p.locator('.vs-banner--warn').isVisible().catch(()=>false));
 await p.locator('.vs-banner--warn button',{hasText:'Bring them back'}).click().catch(()=>{});await p.waitForTimeout(300);
 ok('bringing them back restores the text',await f.locator('h2',{hasText:'Kept while offline'}).count()===1);
 await p.waitForTimeout(1800);ok('backup cleared once saved',await p.evaluate(id=>localStorage.getItem('vs-backup:'+id),docId)===null);
 ok('no page errors',!errs.length,errs.join(' / '));
 await b.close();srv.close();console.log(fails?fails+' failed':'all passed');process.exit(fails?1:0);
})();
