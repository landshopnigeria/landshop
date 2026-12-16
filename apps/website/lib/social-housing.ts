/**
 * Landshop social housing content (owner document "Landshop website: content
 * and user flow", 16 December 2026). Text here is the owner's wording; change
 * it only from an updated owner document.
 */
export type SolutionSlug='develop'|'incubate'|'grow';
export type ProjectKind='House'|'Land';
export type SocialProject={
 slug:string;name:string;kind:ProjectKind;status:'Now selling'|'Available'|'Sold out';
 location:string;state:string;detail?:string;price:string;badge?:string;image:string;
 /** Incubate cards: slots left of 20, only once the owner confirms them. */
 slotsLeft?:number;
 solutions:SolutionSlug[];
 /** Sytemap booking link for Book your plot (owner to supply). Until then it opens the subscription form. */
 bookingUrl?:string;
 /** Home price in naira, filled into the calculator when known. */
 priceValue?:number;
};

export const productLogos:Record<SolutionSlug,string>={
 develop:'/brand/products/develop.png',
 incubate:'/brand/products/incubate.png',
 grow:'/brand/products/grow.png'
};

// Slide photos stay exactly as they were on the approved slider; only the words changed.
export const heroSlides=[
 {slug:'develop' as const,first:'Own Land or a Home,',second:'1% Down',
  line:'Start with 1% and spread the rest over up to 10 years. Verified estates, full documents.',
  button:'Explore Develop',href:'/develop',
  image:'/estates/green-island/residential-concept.webp',mobileImage:'/estates/green-island/residential-concept.webp'},
 {slug:'incubate' as const,first:'Own Property',second:'Together',
  line:'Shared ownership. Buy a slot with others and keep 70% of the value your property earns.',
  button:'Explore Incubate',href:'/incubate',
  image:'/owner/2026/famous-gardens-homepage-2026-11-desktop.jpg',mobileImage:'/owner/2026/famous-gardens-homepage-2026-11-mobile.jpg'},
 {slug:'grow' as const,first:'Own Your Home',second:'With 20% Down',
  line:'Mortgages from 20% down, with up to 30 years to pay.',
  button:'Explore Grow',href:'/grow',secondary:'Calculate my loan',secondaryHref:'/loan-calculator',
  image:'/estates/maiyegun-beach-estate/coastal-site.webp',mobileImage:'/estates/maiyegun-beach-estate/coastal-site.webp'}
];

export const solutionCards:{slug:SolutionSlug;name:string;usp:string;line:string;button:string;href:string;image:string}[]=[
 {slug:'develop',name:'Develop',usp:'1% down. Up to 10 years to pay.',line:'Buy land or a house in a verified estate and pay small, steady amounts.',button:'See properties',href:'/develop',image:'/owner/2026/product-develop.webp'},
 {slug:'incubate',name:'Incubate',usp:'Shared ownership. 70% of the value is yours.',line:'Own a slot in a property with others. The trustee holds the title, and owners share 70% of the rent and growth.',button:'See properties',href:'/incubate',image:'/owner/2026/product-incubate.webp'},
 {slug:'grow',name:'Grow',usp:'20% down. Up to 30 years.',line:'Move into your own home with a mortgage through our partner bank.',button:'See homes',href:'/grow',image:'/owner/2026/product-grow.webp'}
];

export const promise={
 headline:'A home is a right, not a luxury.',
 text:'Too many Nigerians work hard, pay rent every year and still wait for a home of their own. Landshop is here for them: one slot, one instalment, one 20% down payment at a time.',
 scenes:[
  ['Age 25','At 25, I paid rent every year.'],
  ['Age 35','At 35, I paid 20% and moved into my own home.'],
  ['Age 45','At 45, my children grow up in a home that is ours.']
 ] as [string,string][]
};

/** Partner names awaiting logo files and two confirmations in the owner document. */
export const partners=['Living Trust Mortgage Bank','Trustee partner (to confirm)','Federal housing partner (to confirm)'];

export const mortgageBadge='Mortgage available, 20% down';

export const socialProjects:SocialProject[]=[
 {slug:'famous-gardens',name:'Famous Gardens',kind:'House',status:'Now selling',location:'Iberekodo, Ibeju-Lekki, Lagos',state:'Lagos',detail:'2, 3 and 4 bedroom homes',price:'From price per flyer',badge:mortgageBadge,image:'/owner/2026/famous-completed-homes.webp',solutions:['develop','incubate','grow']},
 {slug:'maiyegun-beach-estate',name:'Maiyegun Beach Estate',kind:'House',status:'Available',location:'Jakande, Lekki, Lagos',state:'Lagos',price:'From price per flyer',badge:mortgageBadge,image:'/estates/maiyegun-beach-estate/oceanfront-development.webp',solutions:['develop','incubate','grow']},
 {slug:'blue-diamonds',name:'Blue Diamonds',kind:'Land',status:'Now selling',location:'Airport Road',state:'Lagos',price:'N50m per plot',image:'/estates/blue-diamonds/entrance-concept.webp',solutions:['develop','incubate']},
 {slug:'merit-park',name:'Merit Park',kind:'Land',status:'Sold out',location:'Ibeju-Lekki, Lagos',state:'Lagos',price:'Resale only',image:'/media/drone0.webp',solutions:['develop']},
 {slug:'green-island',name:'Green Island',kind:'Land',status:'Sold out',location:'Iba-Oloja, Ibeju-Lekki, Lagos',state:'Lagos',price:'Resale only',image:'/estates/green-island/site-progress-1.webp',solutions:['develop']}
];

export const solutionPages:Record<SolutionSlug,{
 name:string;headline:string;line:string;kinds:ProjectKind[];
 cardsKicker:string;cardsTitle:string;cardsIntro:string;
 steps:[string,string][];stepsTitle:string;
 cta:{title:string;text:string;label:string;href?:string;action?:'reserve'};
 heroPrimary:{label:string;href:string};heroSecondary:{label:string;href?:string;action?:'reserve'};
 note:string;image:string;
}>={
 develop:{
  name:'Develop',headline:'Own land or a home with 1% down.',
  line:'Pay the rest over up to 10 years, or pay outright in 0 to 3 months. Every estate is verified and comes with full documents.',
  kinds:['House','Land'],cardsKicker:'DEVELOP PROPERTIES',cardsTitle:'Choose a house or land.',
  cardsIntro:'Every card shows the type, status and price. Sold-out estates still open for resale plots.',
  stepsTitle:'Three steps from choosing to owning.',
  steps:[['Pick your property and plot','Choose a house or a plot in a verified estate.'],['Pay 1% to book it','Book your plot and lock in the price.'],['Pay monthly for up to 10 years and collect your documents','Spread the rest and collect your title documents.']],
  cta:{title:'What would it cost you each month?',text:'See your monthly plan in one minute.',label:'See my monthly plan',href:'/loan-calculator?mode=instalment'},
  heroPrimary:{label:'See properties',href:'#solution-properties'},heroSecondary:{label:'See my monthly plan',href:'/loan-calculator?mode=instalment'},
  note:'Prices and availability change. Your offer letter confirms the final price, payment plan and terms.',image:'/owner/2026/product-develop.webp'
 },
 incubate:{
  name:'Incubate',headline:'Shared ownership. 70% of the value is yours.',
  line:'Each property is split into 20 slots. You own your slot, a trustee holds the title for all owners, and owners share 70% of the rent and growth. Landshop keeps 30% for managing it.',
  kinds:['House','Land'],cardsKicker:'INCUBATE PROPERTIES',cardsTitle:'Own a slot in a house or land.',
  cardsIntro:'Each card shows how many of the 20 slots are left and the price per slot.',
  stepsTitle:'Start small, with people you trust.',
  steps:[['Choose a property','Pick a house or land open for Incubate.'],['Buy one or more slots','Each slot is 1 of 20. A trustee holds the title for all owners.'],['Receive your share of rent and growth','Owners share 70% of what the property earns, with yearly statements.']],
  cta:{title:'What would your share cost each month?',text:'See your monthly plan in one minute.',label:'See my monthly plan',href:'/loan-calculator?mode=instalment'},
  heroPrimary:{label:'See properties',href:'#solution-properties'},heroSecondary:{label:'How it works',href:'#how-it-works'},
  note:'Rent and growth are not guaranteed. Your slot agreement sets out the terms.',image:'/owner/2026/product-incubate.webp'
 },
 grow:{
  name:'Grow',headline:'Own your home with 20% down.',
  line:'Pay 20%, and our partner bank finances the rest over up to 30 years, ending by age 60.',
  kinds:['House'],cardsKicker:'GROW HOMES',cardsTitle:'Homes you can buy with a mortgage.',cardsIntro:'Grow covers houses only.',
  stepsTitle:'From your first number to your keys.',
  steps:[['Calculate your loan','See your down payment and monthly repayment.'],['Get your assessment report','We send it by email or WhatsApp.'],['Apply with Living Trust Mortgage Bank and move in','Apply with our partner bank and collect your keys.']],
  cta:{title:'Can you own a home?',text:'Take your mortgage test now.',label:'Calculate my loan',href:'#calculate'},
  heroPrimary:{label:'Calculate my loan',href:'#calculate'},heroSecondary:{label:'See homes',href:'#solution-properties'},
  note:'Figures are estimates. Living Trust Mortgage Bank confirms the final rate, term and approval.',image:'/owner/2026/product-grow.webp'
 }
};

export const growOptions=[
 {kicker:'HOMES BEING BUILT',name:'Beta Mortgage',text:'For homes still being built. Pay 20% now and move in when the home is ready, within 18 to 24 months.'},
 {kicker:'READY TO MOVE IN',name:'Mortgage Xtra',text:'For homes ready to move into now. Pay 20% and move into a finished home.'}
];

export const nigerianStates=['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT Abuja','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'];

export const companyLinks=[
 {title:'About us',href:'/about',description:'Landshop is a social housing company.'},
 {title:'Vision and mission',href:'/company/vision-mission',description:'A Nigeria where every working family owns a home.'},
 {title:'Our team',href:'/company/team',description:'The people behind Landshop, leadership first.'},
 {title:'Career',href:'/company/careers',description:'Open roles at Landshop.'}
];

export const careContact={
 email:'care@landshopnigeria.com',
 phone:'+234 916 997 3359',phoneHref:'tel:+2349169973359',
 whatsapp:'https://wa.me/2348188866772',
 address:'Suite 1, 3rd Floor, King’s Deck, Chevron Drive, Lekki, Lagos'
};
