#!/usr/bin/env node
/* V26 protection gate.
 * Preserve V24 header/footer and V23 filter structure. Explicitly permit
 * the owner-requested Projects menu and three updated hero messages.
 * December 2026 owner brief: six-item navigation (Home, Products, Projects,
 * Company, Services, Contact Us), social icons in the utility strip, new hero
 * copy and removal of the homepage search banner are approved.
 */
const {readFileSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const base=process.env.GITHUB_BASE_REF||'main';
let failures=0;
for(const p of [
 'apps/website/components/SiteHeader.tsx',
 'apps/website/app/site-navigation.css',
 'apps/website/app/icon-treatments.css'
]){
 const prior=execFileSync('git',['show','origin/'+base+':'+p],{encoding:'utf8'});
 const current=readFileSync(p,'utf8');
 const approvedHeader=(content)=>content
  .replace(/ \{label:'Projects',eyebrow:[\s\S]*?(?=\n \{label:'Careers',eyebrow:|\n \{label:'Company',eyebrow:)/, '')
  .replace(/ \{label:'Careers',eyebrow:[\s\S]*?(?=\n \{label:'Company',eyebrow:)/, '')
  .replace(/\n{2,}(?= \{label:'Company',eyebrow:)/g,'\n');
 const expectedV30Header=p.endsWith('/SiteHeader.tsx');
 const groupsOnly=(value)=>value.split('const groups:Group[]=[')[1]?.split("const portal='https://portal.landshopnigeria.com'")[0];
 const topLinksOnly=(value)=>value.split('const topLinks=[')[1]?.split(';')[0];
 const headerStructure=[
  'ls-utility-inner','ls-global-search','ls-glass-header','ls-brand','ls-primary-nav',
  'ls-header-group','ls-mega','ls-mobile-subnav','ls-start','ls-mobile-bottom'
 ];
 // Owner-approved compact navigation shortens these labels only; destinations stay protected.
 const compactLabels=value=>value?.replace("title:'Our Teams'","title:'Our Team'")
  .replace("title:'Contact Landshop'","title:'Contact Us'")
  .replace("title:'Maiyegun Beach Estate'","title:'Maiyegun Beach'")
  .replace("title:'Property Acquisition'","title:'Acquisition'")
  .replace("title:'Cooperatives & Thrift'","title:'Cooperatives'");
 const compactStyle=readFileSync('apps/website/app/compact-public-ui.css','utf8');
 const approvedV30=expectedV30Header&&
  (groupsOnly(prior)===groupsOnly(current)||compactLabels(groupsOnly(prior))===groupsOnly(current))&&groupsOnly(current)?.length>1000&&
  (topLinksOnly(prior)===topLinksOnly(current)||
   topLinksOnly(prior)?.replace(",{text:'Command Center',url:'https://app.landshopnigeria.com/admin',icon:'grid' as const}",'')===topLinksOnly(current))&&
  topLinksOnly(current)?.length>70&&!topLinksOnly(current)?.includes('Command Center')&&
  headerStructure.every(marker=>current.includes(marker))&&
  ['ls30-hamburger','openHover','onMouseEnter','ls30-mega-folding'].every(marker=>current.includes(marker))&&
  (current.includes('ls30-services-grid')||(current.includes('ls-mega-layout')&&compactStyle.includes('grid-template-columns:repeat(2,minmax(0,1fr))')))&&
  (current.includes('ls-utility-collapsed')||
   ['ls31-over-hero','ls31-nav-visible','ls31-nav-hidden','setNavVisible'].every(marker=>current.includes(marker)));
 // December 2026 owner brief: Products (Develop, Incubate, Grow) and Projects are the only
 // dropdowns; Company, Services and Contact Us are direct links; THRIFT stays unpublished.
 const ownerNav2026=expectedV30Header&&(()=>{
  const g=groupsOnly(current)||'';
  const labels=[...g.matchAll(/\{label:'([^']+)'/g)].map(m=>m[1]).join(',');
  const products=[...(g.split("{label:'Projects'")[0]||'').matchAll(/href:'([^']+)'/g)].map(m=>m[1]).join(',');
  return labels==='Products,Projects'&&products==='/develop,/incubate,/grow'&&!current.includes("'/thrift'")&&
   ['href="/about"','href="/services"','href="/contact"','<SocialLinks/>'].every(marker=>current.includes(marker))&&
   topLinksOnly(prior)?.replace(",{text:'Command Center',url:'https://app.landshopnigeria.com/admin',icon:'grid' as const}",'')===topLinksOnly(current)&&
   headerStructure.every(marker=>current.includes(marker))&&
   ['ls30-hamburger','openHover','onMouseEnter','ls30-mega-folding','ls31-over-hero','setNavVisible'].every(marker=>current.includes(marker));
 })();
 const matches=expectedV30Header?(approvedHeader(prior)===approvedHeader(current)||approvedV30||ownerNav2026):prior===current;
 if(!matches){console.error('PROTECTED HEADER CHANGE OUTSIDE APPROVED GROUPS / V30 MOTION: '+p);failures++;}
 else console.log('PRESERVED: '+p);
}
const publicHeader=readFileSync('apps/website/components/SiteHeader.tsx','utf8');
if(publicHeader.includes("text:'Command Center'")||publicHeader.includes("url:'https://app.landshopnigeria.com/admin'")){
 console.error('Internal Command Center link cannot appear in public header');failures++;
}
const v32Style=readFileSync('apps/website/app/v32-editorial-and-hero.css','utf8');
for(const marker of ['v22-article-body','v22-article-sidebar','color:#2BA47A!important','font-size:33px!important','display:inline!important']){
 if(!v32Style.includes(marker)){console.error('Required V32 article/hero styling missing: '+marker);failures++}
}
const home=readFileSync('apps/website/components/LandshopHome.tsx','utf8');
const style=readFileSync('apps/website/app/v23-video-preview.css','utf8');
const required=[
 'data-v23-design="cinematic-property-video-preview"',
 'data-landshop-hero="v16-separated-product-slides"',
 '<ApprovedHomepageContent featured={featured} featuredSlot={featuredSlot}/>',
 // December 2026 owner-approved hero copy (search banner removed by owner request).
 "'Plot Your Way','to the Future'",
 'Turn a Property Idea into',
 'Take Informed Steps',
 'A clearer path to property ownership.',
 'Explore Our Products',
 'Speak With a Consultant',
 'Start Now'
];
for(const marker of required){if(!home.includes(marker)){console.error('V23 preview element missing: '+marker);failures++;}}
const v30Style=readFileSync('apps/website/app/v30-header-motion-and-type.css','utf8');
for(const marker of ['.ls-utility-collapsed','.ls30-services-grid','.ls30-hamburger','ls30-unfold','ls30-fold','font-size:23px','prefers-reduced-motion']){
 if(!v30Style.includes(marker)){console.error('V30 protected site presentation marker missing: '+marker);failures++}
}
// V31 must keep the first navigation layer over the actual hero photograph,
// keep the slim utility bar visible, and use 28px for all public content titles.
const newHeader=readFileSync('apps/website/components/SiteHeader.tsx','utf8');
const v31=readFileSync('apps/website/app/v31-hero-overlay-scroll.css','utf8');
for(const marker of ['ls31-over-hero','ls31-nav-hidden','ls31-nav-visible','setNavVisible','window.requestAnimationFrame']){
 if(!newHeader.includes(marker)){console.error('V31 header behavior missing: '+marker);failures++}
}
for(const marker of ['position:absolute!important','top:100%!important','ls-utility-bar','ls31-nav-hidden','.ls-v23-hero .ls-v23-hero-inner','font-size:28px','prefers-reduced-motion']){
 if(!v31.includes(marker)){console.error('V31 hero/header overlay style missing: '+marker);failures++}
}
for(const marker of ['.ls-v23-hero','prefers-reduced-motion']){
 if(!style.includes(marker)){console.error('V23 style missing: '+marker);failures++;}
}

const layout=readFileSync('apps/website/app/layout.tsx','utf8');
const foot=readFileSync('apps/website/components/SiteFooter.tsx','utf8');
const footerCss=readFileSync('apps/website/app/v24-global-footer.css','utf8');
// Approved copy changes are intentionally not byte-equal to the V23 hero.
// Filter names, carousel hooks, hero layout and the V22 sections remain protected above.
if((home.match(/subtitle:'/g)||[]).length!==3){console.error('Homepage must retain exactly three approved slides.');failures++;}
if(!home.includes('<ApprovedHomepageContent featured={featured} featuredSlot={featuredSlot}/>')){console.error('Homepage content sections missing.');failures++;}
const chromeLayout=/<SiteHeader\/>\{children\}(?:<GlobalArticleCarousel\/>)?<SiteFooter\/>/;
if(!chromeLayout.test(layout)){console.error('Global SiteHeader/SiteFooter order missing or modified.');failures++}
if(layout.includes('<GlobalArticleCarousel/>')&&!layout.includes("import GlobalArticleCarousel from '../components/GlobalArticleCarousel';")){console.error('Global article carousel import missing.');failures++}
const priorFooter=execFileSync('git',['show','origin/'+base+':apps/website/components/SiteFooter.tsx'],{encoding:'utf8'});
// Allow exactly the owner's two copy-only punctuation changes in the footer.
// All structural, navigation, markup and styling changes remain prohibited.
const footerPunctuationOnly=(text)=>text
 .replace('Landshop — Develop, Incubate, Grow','Landshop: Develop, Incubate, Grow')
 .replace(' — link pending verification',' (link pending verification)');
if(foot!==priorFooter&&foot!==footerPunctuationOnly(priorFooter)){
 console.error('Global footer changed outside the two approved copy replacements.');failures++;
}
for(const p of ['apps/website/app/properties/[id]/page.tsx','apps/website/app/properties/[id]/property-details.css','apps/website/app/insights/[slug]/page.tsx']){
 const prior=execFileSync('git',['show','origin/'+base+':'+p],{encoding:'utf8'});
 const current=readFileSync(p,'utf8');
 // Protect the article template byte-for-byte after reversing ONLY the
 // approved arrow component substitution and its import. All content, DOM
 // structure, behavior and data access must remain identical.
 const approvedArrowOnly=p.endsWith('/insights/[slug]/page.tsx')&&
  current.replace(/^import ApprovedArrow from '[^']+';\n/,'')
   .replace(/<ApprovedArrow direction="left" \/>/g,'←')
   .replace(/<ApprovedArrow \/>/g,'→')===prior;
 // Permit only three explicitly requested punctuation/wording changes to
 // property detail copy, without relaxing layout or business logic protection.
 const approvedPropertyCopyOnly=p.endsWith('/properties/[id]/page.tsx')&&prior
  .replace(' listing — view official media, features and prices.',' listing. View official media, features and prices.')
  .replace('Landshop property enquiry — ','Landshop property enquiry: ')
  .replace('From — approved minimum price','Starting at the approved minimum price')===current;
 if(prior!==current&&!approvedArrowOnly&&!approvedPropertyCopyOnly){
  console.error('PROTECTED PROPERTY/ARTICLE DETAIL CHANGED: '+p);failures++;
 }
}
for(const marker of ['<NewsletterSignup/>','<FooterCarousel slides={slidesFromSources()}/>','ls24-global-footer','/testimonials','Privacy Policy','Terms &amp; Conditions']){
 if(!foot.includes(marker)){console.error('V24 footer content missing: '+marker);failures++}
}
for(const marker of ['.ls24-glass-area','.ls24-newsletter-glass','.ls24-footer-bottom','.ls24-carousel-shell',"landshop-footer-cris6882.svg"]){
 if(!footerCss.includes(marker)){console.error('V24 footer style missing: '+marker);failures++}
}
for(const source of ['apps/website/components/ContentShell.tsx','apps/website/components/MarketChrome.tsx','apps/website/components/LandshopHome.tsx']){
 const body=readFileSync(source,'utf8');
 if(body.includes('<SiteFooter/>')){console.error('Duplicate local SiteFooter render in '+source);failures++}
}

// V33: every public carousel advances on a timer and pauses on interaction.
// Property video embeds must never be interrupted by a timer.
const carouselHook=readFileSync('apps/website/components/useCarouselPlayback.ts','utf8');
for(const marker of ['setInterval','onMouseEnter','onMouseLeave','onFocusCapture',
 'onBlurCapture','onTouchStart','onTouchEnd','visibilitychange','prefers-reduced-motion']){
 if(!carouselHook.includes(marker)){console.error('Carousel shared pause requirement missing: '+marker);failures++}
}
for(const path of ['LandshopHome.tsx','ApprovedHomepageContent.tsx','V22HomeSections.tsx','GlobalArticleCarousel.tsx',
 'FooterInteractive.tsx','PropertyMediaCarousel.tsx']){
 const content=readFileSync('apps/website/components/'+path,'utf8');
 if(!content.includes('useCarouselPlayback(')){
  console.error('Public carousel missing automatic playback: '+path);failures++;
 }
}
const homeSections=readFileSync('apps/website/components/ApprovedHomepageContent.tsx','utf8');
for(const name of ['articlePlayback','reviewPlayback','locationPlayback']){
 if(!homeSections.includes(name)){console.error('Missing homepage carousel auto rotation '+name);failures++}
}
const propertyMedia=readFileSync('apps/website/components/PropertyMediaCarousel.tsx','utf8');
if(!propertyMedia.includes("items[active]?.type!=='image'")){
 console.error('Embedded video playback must remain user controlled');failures++;
}

if(failures)process.exitCode=1;
else console.log('PASS: approved Projects/Careers additions, protected global header/footer, property detail and article templates.');
