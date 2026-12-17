import {chromium} from 'playwright';
const root=process.env.LANDSHOP_TEST_URL||'http://127.0.0.1:3000';
const routes=['/','/about','/develop','/grow','/loan-calculator','/contact','/company/vision-mission','/company/team','/products','/properties','/projects','/collections/prime','/insights'];
const widths=[240,280,320,375,768,1440,3840];
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const errors=[];
try{
 const context=await browser.newContext({locale:'en-NG',reducedMotion:'reduce',deviceScaleFactor:1});
 // Layout checks pause the marketing pop-up (owner rule: at most two per visit) so it cannot cover controls.
 await context.addInitScript(()=>{try{localStorage.setItem('landshop:popup-paused-until:v2',String(Date.now()+864e5))}catch{}});
 const page=await context.newPage();
 const navPage=await context.newPage();
 await navPage.setViewportSize({width:1440,height:900});
 await navPage.goto(root+'/about',{waitUntil:'domcontentloaded'});
 // Owner round 3 (16 Dec 2026): Company opens a small single-column list on black;
 // Insights and Contact Us are direct links; Partner with us is the header button.
 for(const group of ['Company']){
  await navPage.getByRole('button',{name:group,exact:true}).hover();
  const drop=navPage.locator('.ls-group-open .ls-company-drop');
  await drop.waitFor({state:'visible'});
  await navPage.waitForTimeout(250);
  const menu=await drop.evaluate(list=>{
   const links=[...list.querySelectorAll('a')];
   const rect=list.getBoundingClientRect();
   return {count:links.length,columns:new Set(links.map(link=>Math.round(link.getBoundingClientRect().left))).size,
    background:getComputedStyle(list).backgroundColor,width:Math.round(rect.width),bottom:rect.bottom,viewport:innerHeight,
    weights:links.map(link=>Number(getComputedStyle(link).fontWeight))};
  });
  if(menu.count!==4||menu.columns!==1||menu.width>320||menu.bottom>menu.viewport||!/^rgb\((1[0-9]|[0-9]), (1[0-9]|[0-9]), (1[0-9]|[0-9])\)$/.test(menu.background)||menu.weights.some(w=>w>500))
   errors.push('COMPANY DROPDOWN: '+JSON.stringify(menu));
 }
 // Verify actual client transitions, not just direct HTTP page loads.
 for(const [label,path] of [['Insights','/insights'],['Contact Us','/contact'],['Home','/']]){
  await navPage.getByRole('navigation',{name:'Site navigation'}).getByRole('link',{name:label,exact:true}).click();
  try{await navPage.waitForURL(root+path,{timeout:15000});await navPage.locator('h1').waitFor({state:'visible',timeout:5000});}
  catch(error){errors.push('CLIENT NAVIGATION '+path+': '+String(error));}
 }
 await navPage.close();

 for(const path of routes){
  for(const width of widths){
   const height=width<600?760:width<1100?1000:1100;
   await page.setViewportSize({width,height});
   let response;
   try{response=await page.goto(root+path,{waitUntil:'domcontentloaded',timeout:30000});}
   catch(error){errors.push(path+' @'+width+': navigation failed '+String(error));continue;}
   if(response?.status()!==200){errors.push(path+' @'+width+': HTTP '+response?.status());continue;}
   const result=await page.evaluate(()=>{
    const doc=document.documentElement;
    return {viewport:window.innerWidth,
      documentWidth:doc.scrollWidth,
      bodyWidth:document.body.scrollWidth,
      hasH1:Boolean(document.querySelector('h1')),
      hasTitle:Boolean(document.title?.trim()),
      hasDescription:Boolean(document.querySelector('meta[name="description"]')?.getAttribute('content')?.trim()),
      linksWithoutLabels:[...document.querySelectorAll('a')].filter(a=>!((a.textContent||'').trim()||a.getAttribute('aria-label')||a.querySelector('img[alt]'))).length
    };
   });
   if(Math.max(result.documentWidth,result.bodyWidth)>width+3){
    const overflow=await page.evaluate(()=>{
      const width=window.innerWidth;
      return [...document.querySelectorAll('body *')].map(element=>{
       const r=element.getBoundingClientRect();
       return {tag:element.tagName.toLowerCase(),className:typeof element.className==='string'?element.className.slice(0,125):'',
         left:Math.round(r.left),right:Math.round(r.right),scrollWidth:element.scrollWidth,clientWidth:element.clientWidth};
      }).filter(x=>x.right>width+3 && x.left<width && x.right-x.left>0).sort((a,b)=>b.right-a.right).slice(0,12);
    });
    console.error('OVERFLOW ELEMENTS',path,width,JSON.stringify(overflow));
    errors.push(path+' @'+width+': horizontal page overflow '+Math.max(result.documentWidth,result.bodyWidth)+'px');
   }
   if(!result.hasH1||!result.hasTitle||!result.hasDescription)
    errors.push(path+' @'+width+': missing essential heading/title/description');
   // Validate the computed icon treatment, not only the CSS source.
   // Run once per route at a typical phone width to catch runtime regressions.
   if(width===375){
    // Open the mobile menu to measure its real rendered V dropdown indicators.
    // An ancestor with display:none would otherwise leave SVG intrinsic widths
    // at 27px even though the live dropdown caret style is 17px.
    try{
     await page.locator('.ls-menu-button').click({timeout:5000});
     await page.locator('.ls-primary-nav.ls-nav-mobile-open').waitFor({state:'visible',timeout:5000});
    }catch(error){errors.push(path+' @375px: mobile navigation did not open '+String(error))}
    const iconAudit=await page.evaluate(()=>{
     const visible=element=>{
      const style=getComputedStyle(element);
      return style.display!=='none'&&style.visibility!=='hidden'&&element.getClientRects().length>0;
     };
     const dimensions=element=>{
      const style=getComputedStyle(element);
      return {width:parseFloat(style.width),height:parseFloat(style.height)};
     };
     const allIcons=[...document.querySelectorAll('svg.ls-icon')];
     const icons=allIcons.filter(visible);
     // The mobile nav is collapsed by default. Inspect its computed caret
     // dimensions even before a customer opens the menu.
     const navChevrons=allIcons.filter(icon=>icon.matches('.ls-site-chrome .ls-primary-nav .ls-nav-toggle .ls-icon-chevron'));
     // Approved: 19px icons and search, 18.5px short arrows and V carets.
     // The scroll button's arrow is a little larger, as the owner asked (16 Dec 2026).
     // Owner round 8 (17 Dec 2026): the mobile menu rows use the larger orange icons of the owner's reference.
     const actionIcons=icons.filter(icon=>!navChevrons.includes(icon)&&!icon.closest('.ls-scroll-dir')&&!icon.matches('.ls-m-icon')&&!icon.closest('.ls-mobile-bottom'));
     // Classify search separately so its intentional compact sizing is validated.
     const directionalIcons=actionIcons.filter(icon=>icon.classList.contains('ls-icon-directional'));
     const searchPath='M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z m6-2 5 5';
     const compactSearch=actionIcons.filter(icon=>icon.closest('.ls-global-search')&&icon.querySelector('path')?.getAttribute('d')===searchPath);
     const generalIcons=actionIcons.filter(icon=>!directionalIcons.includes(icon)&&!compactSearch.includes(icon));
     const wrongIconSizes=generalIcons.map(icon=>({className:icon.getAttribute('class'),...dimensions(icon)}))
      .filter(icon=>Math.abs(icon.width-19)>.1||Math.abs(icon.height-19)>.1).slice(0,8);
     const wrongCompactSearchSizes=compactSearch.map(icon=>({className:icon.getAttribute('class'),...dimensions(icon)}))
      .filter(icon=>Math.abs(icon.width-19)>.1||Math.abs(icon.height-19)>.1).slice(0,8);
     const wrongDirectionalSizes=directionalIcons.map(icon=>({className:icon.getAttribute('class'),...dimensions(icon)}))
      .filter(icon=>Math.abs(icon.width-18.5)>.1||Math.abs(icon.height-18.5)>.1).slice(0,8);
     const wrongChevrons=navChevrons.map(icon=>({...dimensions(icon),path:icon.querySelector('path')?.getAttribute('d')}))
      .filter(icon=>Math.abs(icon.width-18.5)>.1||Math.abs(icon.height-18.5)>.1||icon.path!=='M5.5 9l6.5 6.5L18.5 9').slice(0,8);
     const approvedPath='M2.5 12h19 M14.5 5l7 7-7 7';
     const wrongArrows=[...document.querySelectorAll('svg.ls-approved-arrow')].filter(visible)
      .filter(icon=>icon.querySelector('path')?.getAttribute('d')!==approvedPath).slice(0,8)
      .map(icon=>icon.querySelector('path')?.getAttribute('d'));
     const oldArrowGlyphs=/[→←↗↖↘↙➔➜➝⟶⇢⇠›‹»«❯❮⟩⟨➤⇒⇨⇦]/;
     const legacyArrowActions=[...document.querySelectorAll('a,button')].filter(visible)
      .filter(element=>oldArrowGlyphs.test(element.textContent||'')).slice(0,8)
      .map(element=>(element.textContent||'').trim().slice(0,90));
     const menu=document.querySelector('.ls30-hamburger');
     const mobileMenu=menu&&visible(menu)?dimensions(menu):null;
     return {iconCount:actionIcons.length,directionalCount:directionalIcons.length,dropdownCount:navChevrons.length,wrongIconSizes,wrongCompactSearchSizes,wrongDirectionalSizes,wrongChevrons,wrongArrows,legacyArrowActions,mobileMenu};
    });
    if(!iconAudit.iconCount||!iconAudit.directionalCount||!iconAudit.dropdownCount||iconAudit.wrongIconSizes.length||iconAudit.wrongCompactSearchSizes.length||iconAudit.wrongDirectionalSizes.length||iconAudit.wrongChevrons.length||iconAudit.wrongArrows.length||iconAudit.legacyArrowActions.length||
       !iconAudit.mobileMenu||Math.abs(iconAudit.mobileMenu.width-19)>.1||Math.abs(iconAudit.mobileMenu.height-19)>.1)
     errors.push(path+' @375px: 19px icons / 18.5px arrows and V carets runtime audit failed '+JSON.stringify(iconAudit));
    console.log('APPROVED ICON RUNTIME',path,JSON.stringify(iconAudit));
   }
   console.log('CHECK',path,width,JSON.stringify(result));
  }
 }
 for(const path of ['/robots.txt','/sitemap.xml','/llms.txt']){
  const response=await page.request.get(root+path);
  if(response.status()!==200)errors.push(path+': expected 200, received '+response.status());
 }
 const homepage=await page.request.get(root+'/');
 const home=await homepage.text();
 if(!home.includes('application/ld+json')||!home.includes('schema.org'))
  errors.push('Homepage organization/website structured data missing');
 const search=await page.request.get(root+'/search?q=estate');
 const html=await search.text();
 if(!/noindex/i.test(html))errors.push('Internal search results must be noindex');
 const contact=await page.request.get(root+'/api/contact');
 if((contact.headers()['x-content-type-options']||'')!=='nosniff')errors.push('Security nosniff header missing');
 if(!(homepage.headers()['strict-transport-security']||'').includes('max-age='))errors.push('HSTS header missing');
 // Interactive proof that the glass header is on the hero image, not above it,
 // and slides out/in on both desktop and touch-sized screens.
 const motionContext=await browser.newContext({locale:'en-NG',reducedMotion:'no-preference'});
 await motionContext.addInitScript(()=>{try{localStorage.setItem('landshop:popup-paused-until:v2',String(Date.now()+864e5))}catch{}});
 try{
  const motionPage=await motionContext.newPage();
  for(const width of [375,1440]){
   await motionPage.setViewportSize({width,height:width<600?760:920});
   await motionPage.goto(root+'/',{waitUntil:'domcontentloaded',timeout:30000});
   await motionPage.waitForTimeout(650);
   const layout=await motionPage.evaluate(()=>{
    const utility=document.querySelector('.ls-utility-bar')?.getBoundingClientRect();
    const nav=document.querySelector('.ls-glass-header')?.getBoundingClientRect();
    const hero=document.querySelector('.ls-v23-hero')?.getBoundingClientRect();
    const headline=document.querySelector('.ls-v23-hero-title');
    return {utilityBottom:utility?.bottom??-1,navTop:nav?.top??-1,
      navBottom:nav?.bottom??-1,heroTop:hero?.top??-1,
      heroBottom:hero?.bottom??-1,headlineTop:headline?.getBoundingClientRect().top??-1,
      titleSize:headline?getComputedStyle(headline).fontSize:'none'};
   });
   if(Math.abs(layout.heroTop-layout.utilityBottom)>8||
      layout.navTop<layout.heroTop-5||layout.navTop>layout.heroTop+25||
      layout.navBottom>=layout.heroBottom||
      layout.headlineTop<layout.navBottom+15)
    errors.push('V31 overlay '+width+'px: header must be on hero with separate headline: '+JSON.stringify(layout));
   // Owner round 8 (17 Dec 2026): larger titles again: 72px desktop, 60px tablet, 44px phone, 38px small phone.
   const expectedTitle=width>1100?'72px':width>700?'60px':width>360?'44px':'38px';
   if(layout.titleSize!==expectedTitle)
    errors.push('Hero title at '+width+'px must be '+expectedTitle+', got '+layout.titleSize);
   const heroPresentation=await motionPage.evaluate(()=>{
    const heading=document.querySelector('.ls-v23-hero-title');
    const outer=heading?.getBoundingClientRect();
    const first=heading?.querySelector('span');
    const second=heading?.querySelector('strong');
    const utility=document.querySelector('.ls-utility-links');
    const adminLink=document.querySelector('.ls-site-chrome a[href="https://app.landshopnigeria.com/admin"]');
    return {
     width:outer?.width??0,
     firstDisplay:first?getComputedStyle(first).display:'none',
     secondDisplay:second?getComputedStyle(second).display:'none',
     publicCommandCenter:Boolean(adminLink)||Boolean(utility?.textContent?.includes('Command Center'))
    };
   });
   if(heroPresentation.firstDisplay!=='inline'||heroPresentation.secondDisplay!=='inline')
    errors.push('V32 hero headline must wrap naturally instead of forced breaks: '+JSON.stringify(heroPresentation));
   if(width>700&&heroPresentation.width<650)
    errors.push('V32 desktop hero headline did not gain sufficient width: '+JSON.stringify(heroPresentation));
   if(heroPresentation.publicCommandCenter)
    errors.push('V32 Command Center must not appear in public header');
   await motionPage.evaluate(()=>window.scrollTo({top:800,behavior:'instant'}));
   try{await motionPage.waitForFunction(()=>document.querySelector('.ls-site-chrome')?.classList.contains('ls31-nav-hidden'),null,{timeout:3500})}
   catch{errors.push('V31 main header did not hide on downward scroll @'+width+'px')}
   const topAfterDown=await motionPage.evaluate(()=>{
    const el=document.querySelector('.ls-utility-bar');
    return el?{visible:getComputedStyle(el).visibility,top:el.getBoundingClientRect().top}:null;
   });
   if(!topAfterDown||topAfterDown.visible!=='visible'||Math.abs(topAfterDown.top)>3)
    errors.push('V31 top utility bar should remain visible @'+width+'px: '+JSON.stringify(topAfterDown));
   await motionPage.evaluate(()=>window.scrollTo({top:260,behavior:'instant'}));
   try{await motionPage.waitForFunction(()=>document.querySelector('.ls-site-chrome')?.classList.contains('ls31-nav-visible'),null,{timeout:3500})}
   catch{const diagnostics=await motionPage.evaluate(()=>({scrollY:window.scrollY,scrollHeight:document.documentElement.scrollHeight,nav:document.querySelector('.ls-site-chrome')?.className}));errors.push('V31 main header did not return on upward scroll @'+width+'px: '+JSON.stringify(diagnostics))}
   console.log('V31 HEADER/MOTION CHECK',width,JSON.stringify(layout));
  }
  await motionPage.goto(root+'/insights/property-due-diligence',{waitUntil:'domcontentloaded',timeout:30000});
  const articleColors=await motionPage.evaluate(()=>{
   const bodyHeading=document.querySelector('.v22-article-body section h2');
   const sidebarHeading=document.querySelector('.v22-article-sidebar h3');
   return {body:bodyHeading?getComputedStyle(bodyHeading).color:'missing',
    sidebar:sidebarHeading?getComputedStyle(sidebarHeading).color:'missing'};
  });
  if(articleColors.body!=='rgb(43, 164, 122)'||articleColors.sidebar!=='rgb(43, 164, 122)')
   errors.push('V32 article detail headings should use official primary green: '+JSON.stringify(articleColors));
  console.log('V32 ARTICLE HEADING CHECK',JSON.stringify(articleColors));

  // The owner-approved article hero must work for both sample stories.
  // Verify gallery order, usable controls, photos, compact typography, and
  // preservation of the long-form body/sidebar on the actual rendered page.
  for(const slug of ['marketing-property-online','first-home-nigeria']){
   await motionPage.setViewportSize({width:1440,height:920});
   const response=await motionPage.goto(root+'/insights/'+slug,{waitUntil:'domcontentloaded',timeout:30000});
   if(response?.status()!==200){errors.push('ARTICLE HERO '+slug+': HTTP '+response?.status());continue}
   try{
    await motionPage.waitForSelector('.lsah-slide-img.lsah-slide-active',{timeout:10000});
    await motionPage.waitForFunction(()=>{const img=document.querySelector('.lsah-slide-img.lsah-slide-active');return img&&img.complete&&img.naturalWidth>0},null,{timeout:12000});
    const state=await motionPage.evaluate(()=>{
     const title=document.querySelector('.lsah-title');
     return {hero:!!document.querySelector('.lsah-hero'),titleSize:title?parseFloat(getComputedStyle(title).fontSize):0,
      slides:document.querySelectorAll('.lsah-slide-img').length,
      glass:!!document.querySelector('.lsah-glass'),
      contact:document.querySelector('.lsah-primary-cta')?.getAttribute('href'),
      body:!!document.querySelector('.v22-article-body'),sidebar:!!document.querySelector('.v22-article-sidebar'),
      image:document.querySelector('.lsah-slide-img.lsah-slide-active')?.getAttribute('src')};
    });
    if(!state.hero||!state.glass||state.titleSize>32.1||state.titleSize<25||state.slides!==3||state.contact!=='/contact'||!state.body||!state.sidebar)
     errors.push('ARTICLE HERO '+slug+' missing preview contract: '+JSON.stringify(state));
    if(slug==='marketing-property-online'&&!state.image?.includes('garden-property-filming'))
     errors.push('Marketing article does not open with its approved filming photo');
    if(slug==='first-home-nigeria'&&!state.image?.includes('famous-completed-homes'))
     errors.push('First-home article does not open with its approved estate photo');
    await motionPage.getByRole('button',{name:'Next photograph'}).click();
    if(!((await motionPage.locator('.lsah-slide-count').innerText()).includes('02 / 03')))
     errors.push('ARTICLE HERO '+slug+': next-slide button did not advance');
    await motionPage.getByRole('button',{name:'Previous photograph'}).click();
    if(!((await motionPage.locator('.lsah-slide-count').innerText()).includes('01 / 03')))
     errors.push('ARTICLE HERO '+slug+': previous-slide button did not reverse');
    await motionPage.getByRole('button',{name:'Pause',exact:true}).click();
    if(!((await motionPage.getByRole('button',{name:'Play',exact:true}).count())===1))
     errors.push('ARTICLE HERO '+slug+': pause button did not toggle');
    await motionPage.setViewportSize({width:375,height:760});
    const mobile=await motionPage.evaluate(()=>({
     width:document.documentElement.scrollWidth,
     titleSize:parseFloat(getComputedStyle(document.querySelector('.lsah-title')).fontSize),
     heroHeight:Math.round(document.querySelector('.lsah-hero').getBoundingClientRect().height)
    }));
    if(mobile.width>378||mobile.titleSize>26.1||mobile.heroHeight<590)
     errors.push('ARTICLE HERO '+slug+': mobile layout differs from approved preview '+JSON.stringify(mobile));
    console.log('APPROVED ARTICLE HERO CHECK',slug,JSON.stringify({desktop:state,mobile}));
   }catch(error){errors.push('ARTICLE HERO '+slug+': interactive browser test failed '+String(error))}
  }
  await motionPage.setViewportSize({width:1440,height:920});

  // V33 interactive regression: hovering over a carousel freezes its slide,
  // leaving it resumes timer-based advancement without clicking controls.
  await motionPage.goto(root+'/',{waitUntil:'domcontentloaded',timeout:30000});
  await motionPage.waitForSelector('.lsap-quote blockquote');
  await motionPage.hover('.lsap-quote');
  await motionPage.waitForTimeout(650);
  const quoteBefore=await motionPage.locator('.lsap-quote blockquote').textContent();
  await motionPage.waitForTimeout(7600);
  const quoteWhileHovered=await motionPage.locator('.lsap-quote blockquote').textContent();
  if(quoteBefore!==quoteWhileHovered)
   errors.push('Approved-home testimonial carousel advanced while mouse was hovering');
  await motionPage.mouse.move(0,0);
  try{
   await motionPage.waitForFunction(before=>document.querySelector('.lsap-quote blockquote')?.textContent!==before,quoteBefore,{timeout:10000});
  }catch{
   errors.push('V33 testimonial carousel did not resume automatic advance after mouse exit');
  }
  console.log('V33 CAROUSEL HOVER/RESUME CHECK',JSON.stringify({frozen:quoteBefore===quoteWhileHovered}));
  await motionPage.close();
 }finally{await motionContext.close()}
 console.log('READINESS RESULT:',errors.length?'FAIL':'PASS',errors.length,'errors');
 if(errors.length){for(const e of errors)console.error('ERROR',e);process.exitCode=1;}
 await context.close();
}finally{await browser.close()}
