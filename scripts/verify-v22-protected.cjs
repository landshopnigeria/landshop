#!/usr/bin/env node
/* V26 protection gate.
 * Preserve V24 header/footer and V23 filter structure. Explicitly permit
 * the owner-requested Projects menu and three updated hero messages.
 * December 2026 owner brief and review: navigation is Home, Products, Projects,
 * Company, Services, Insights and Contact Us; social icons replace the utility
 * strip slogan; the Account link is removed; new hero copy; no homepage search banner.
 * 16 December 2026 owner content document: header, slider and footer DESIGN stay as they
 * were; only their words change. Navigation is Home, Company (dropdown), Insights and the
 * orange Partnerships button. Homepage keeps the reviews carousel; the article and
 * location rows were removed by the owner (articles stay under Insights).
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
 // December 2026 owner review: Products (Develop, Incubate, Grow), Projects and Services are
 // dropdowns; Company, Insights and Contact Us are direct links; THRIFT stays unpublished.
 const ownerNav2026=expectedV30Header&&(()=>{
  const g=groupsOnly(current)||'';
  const labels=[...g.matchAll(/\{label:'([^']+)'/g)].map(m=>m[1]).join(',');
  const products=[...(g.split("{label:'Projects'")[0]||'').matchAll(/href:'([^']+)'/g)].map(m=>m[1]).join(',');
  return labels==='Products,Projects,Services'&&products==='/develop,/incubate,/grow'&&!current.includes("'/thrift'")&&
   ['href="/about"','href="/insights"','href="/contact"','>Contact Us<','<SocialLinks/>'].every(marker=>current.includes(marker))&&
   topLinksOnly(current)==="{text:'Realtor Portal',url:portal,icon:'key' as const}]"&&
   headerStructure.every(marker=>current.includes(marker))&&
   ['ls30-hamburger','openHover','onMouseEnter','ls30-mega-folding','ls31-over-hero','setNavVisible'].every(marker=>current.includes(marker));
 })();
 // 16 Dec 2026 owner document: same header markup and motion, words only.
 const ownerDoc16Dec=expectedV30Header&&(()=>{
  const g=groupsOnly(current)||'';
  const labels=[...g.matchAll(/\{label:'([^']+)'/g)].map(m=>m[1]).join(',');
  return labels==='Company'&&g.includes('companyLinks.map(')&&!current.includes("'/thrift'")&&
   ['href="/insights"','href="/partnerships"','>Partnerships<','<SocialLinks/>'].every(marker=>current.includes(marker))&&
   topLinksOnly(current)==="{text:'Realtor Portal',url:portal,icon:'key' as const}]"&&
   headerStructure.every(marker=>current.includes(marker))&&
   ['ls30-hamburger','openHover','onMouseEnter','ls30-mega-folding','ls31-over-hero','setNavVisible'].every(marker=>current.includes(marker));
 })();
 // 16 Dec 2026 owner rounds 3 and 4: Home, Company (small black list), Insights, Contact Us;
 // orange Partner with us opens the Contact Us page; the top-right bar says Become a realtor.
 const ownerRound3=expectedV30Header&&(()=>{
  const g=groupsOnly(current)||'';
  const labels=[...g.matchAll(/\{label:'([^']+)'/g)].map(m=>m[1]).join(',');
  return labels==='Company'&&g.includes('companyLinks.map(')&&!current.includes("'/thrift'")&&
   ['href="/insights"','href="/contact"','>Contact Us<','>Partner with us<','href={partnerWithUs}',"const partnerWithUs='/contact'",'>Become a realtor<',"portal+'/?mode=signup'",'ls-company-drop','<SocialLinks/>'].every(marker=>current.includes(marker))&&
   !current.includes('Realtor Portal')&&!current.includes('const topLinks=')&&
   headerStructure.filter(m=>m!=='ls-mega').every(marker=>current.includes(marker))&&
   ['ls30-hamburger','openHover','onMouseEnter','ls31-over-hero','setNavVisible'].every(marker=>current.includes(marker));
 })();
 const matches=expectedV30Header?(approvedHeader(prior)===approvedHeader(current)||approvedV30||ownerNav2026||ownerDoc16Dec||ownerRound3):prior===current;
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
 // 16 Dec 2026 owner document: slide words come from lib/social-housing.ts.
 "import {heroSlides} from '../lib/social-housing';",
 'HeroTypingTitle','hero-v16-actions'
];
for(const marker of required){if(!home.includes(marker)){console.error('V23 preview element missing: '+marker);failures++;}}
const slideCopy=readFileSync('apps/website/lib/social-housing.ts','utf8');
for(const marker of ["first:'Own Land or a Home,'","first:'Own Property'","first:'Own Your Home'",
 // Slide photographs stay exactly as on the approved slider.
 "image:'/estates/green-island/residential-concept.webp'","image:'/owner/2026/famous-gardens-homepage-2026-11-desktop.jpg'","image:'/estates/maiyegun-beach-estate/coastal-site.webp'"]){
 if(!slideCopy.includes(marker)){console.error('Owner slide copy or photo missing: '+marker);failures++;}
}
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
if((slideCopy.split('export const heroSlides=[')[1]?.split('];')[0].match(/\{slug:'/g)||[]).length!==3){console.error('Homepage must retain exactly three approved slides.');failures++;}
if(!home.includes('<ApprovedHomepageContent featured={featured} featuredSlot={featuredSlot}/>')){console.error('Homepage content sections missing.');failures++;}
const chromeLayout=/<SiteHeader\/>(?:<Breadcrumb\/>)?\{children\}(?:<GlobalArticleCarousel\/>)?<SiteFooter\/>/;
if(!chromeLayout.test(layout)){console.error('Global SiteHeader/SiteFooter order missing or modified.');failures++}
if(layout.includes('<GlobalArticleCarousel/>')&&!layout.includes("import GlobalArticleCarousel from '../components/GlobalArticleCarousel';")){console.error('Global article carousel import missing.');failures++}
const priorFooter=execFileSync('git',['show','origin/'+base+':apps/website/components/SiteFooter.tsx'],{encoding:'utf8'});
// Allow exactly the owner's two copy-only punctuation changes in the footer.
// All structural, navigation, markup and styling changes remain prohibited.
const footerPunctuationOnly=(text)=>text
 .replace('Landshop — Develop, Incubate, Grow','Landshop: Develop, Incubate, Grow')
 .replace(' — link pending verification',' (link pending verification)');
// 16 Dec 2026 owner document: footer link words only. The markup outside the three link
// lists, the brand copy line and the legal row must stay identical.
const footerWordsOnly=(text)=>text
 .replace("import Link from './SiteLink';","import Link from 'next/link';")
 .replace(/const company=\[[\s\S]*?\nconst socials=\[/,'const socials=[').replace(/^\/\/ Owner document[^\n]*\n/m,'')
 .replace(/<p className="ls24-footer-brand-copy">[^<]*<\/p>/,'')
 .replace(/<nav className="ls24-legal-links"[\s\S]*?<\/nav>/,'')
 .replace(/<FooterLinks label="[^"]+" items=\{(company|explore|resources)\}\/>/g,'<FooterLinks $1/>')
 .replace(/\{items\.map\([\s\S]*?\)\}\n <\/nav>/,'ITEMS\n </nav>')
 .replace(/ for\(let i=0;[^\n]*\n/,'').replace(/ \/\/ Articles are shown only under Insights[^\n]*\n void articles;slides\.push\(\.\.\.reviews\);\n/,'');
if(foot!==priorFooter&&foot!==footerPunctuationOnly(priorFooter)&&footerWordsOnly(foot)!==footerWordsOnly(priorFooter)){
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
for(const marker of ['<NewsletterSignup/>','<FooterCarousel slides={slidesFromSources()}/>','ls24-global-footer','/testimonials','href="/privacy"','label="Solutions"','label="Company"','label="Contact"']){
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
// GlobalArticleCarousel is retired (owner round 3: articles live only under Insights).
for(const path of ['LandshopHome.tsx','ApprovedHomepageContent.tsx','V22HomeSections.tsx',
 'FooterInteractive.tsx','PropertyMediaCarousel.tsx']){
 const content=readFileSync('apps/website/components/'+path,'utf8');
 if(!content.includes('useCarouselPlayback(')){
  console.error('Public carousel missing automatic playback: '+path);failures++;
 }
}
const homeSections=readFileSync('apps/website/components/ApprovedHomepageContent.tsx','utf8');
for(const name of ['reviewPlayback']){
 if(!homeSections.includes(name)){console.error('Missing homepage carousel auto rotation '+name);failures++}
}
const propertyMedia=readFileSync('apps/website/components/PropertyMediaCarousel.tsx','utf8');
if(!propertyMedia.includes("items[active]?.type!=='image'")){
 console.error('Embedded video playback must remain user controlled');failures++;
}

if(failures)process.exitCode=1;
else console.log('PASS: approved Projects/Careers additions, protected global header/footer, property detail and article templates.');
