// Shared formatting for the platform admin pages (17 Dec 2026). Amounts are stored in kobo.
export const naira=(kobo:number|null|undefined)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(Number(kobo||0)/100);
export const date=(iso:string|null|undefined)=>iso?new Date(iso).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'}):'—';
export const dateTime=(iso:string|null|undefined)=>iso?new Date(iso).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'}):'—';
export const label=(s:string|null|undefined)=>s?s.charAt(0).toUpperCase()+s.slice(1).replaceAll('_',' '):'—';
/** Converts a naira amount typed by staff ("1,250,000.50") to kobo, or null when invalid. */
export const toKobo=(v:string)=>{const n=Number(v.replace(/[,\s₦]/g,''));return Number.isFinite(n)&&n>0?Math.round(n*100):null};
export const MANAGEMENT=['owner','ceo','founder','admin','technology_officer','technology_consultant'];
