import {estatePortfolio} from './estate-portfolio';
/** Website media managed from the admin CMS (owner round 7, 16 Dec 2026):
 * the "From our archive" carousel and the partner logo band. */
export type SiteMediaKind='image'|'video'|'youtube';
export type SiteMediaItem={id:string;kind:SiteMediaKind;url:string;caption:string};
export const siteMediaCollections=['archive','partner_logos'] as const;
export type SiteMediaCollection=typeof siteMediaCollections[number];

/** Shown until the CMS answers, and whenever it has nothing. */
export const defaultArchive:SiteMediaItem[]=[
 ['/owner/2026/merit-park-archival-signage.jpg','Merit Park, the original estate signage'],
 ['/media/maiyegun0.webp','Maiyegun Beach Estate'],
 ['/estates/green-island/site-progress-1.webp','Green Island, estate signage on site'],
 ['/estates/green-island/site-progress-2.webp','Green Island from the air'],
 ['/estates/maiyegun-beach-estate/oceanfront-development.webp','Maiyegun Beach Estate, beachside roads'],
 ['/estates/maiyegun-beach-estate/coastal-road.webp','Maiyegun Beach Estate, the coastal road']
].map(([url,caption])=>({id:url,kind:'image' as const,url,caption}))
 // Plus each estate's own archive photo from the owner estate records, without repeats.
 .concat(estatePortfolio.map(e=>e.images.find(i=>i.kind==='archive-photo')).filter((i):i is NonNullable<typeof i>=>Boolean(i)).map(i=>({id:i.src,kind:'image' as const,url:i.src,caption:i.caption})))
 .filter((item,index,all)=>all.findIndex(other=>other.url===item.url)===index);

export function youtubeId(url:string){
 const m=url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
 return m?m[1]:null;
}
const SAFE_MEDIA=/^(\/[A-Za-z0-9._\/-]+|https:\/\/(www\.)?landshopnigeria\.com\/[A-Za-z0-9._\/-]+|https:\/\/iwkfagzkogzidrbbezds\.supabase\.co\/storage\/v1\/object\/public\/landshop-website-public\/[A-Za-z0-9._\/-]+)$/;
export function safeSiteMedia(item:Partial<SiteMediaItem>):item is SiteMediaItem{
 if(!item||typeof item.url!=='string'||typeof item.id!=='string')return false;
 if(item.kind==='youtube')return Boolean(youtubeId(item.url));
 return (item.kind==='image'||item.kind==='video')&&SAFE_MEDIA.test(item.url);
}
