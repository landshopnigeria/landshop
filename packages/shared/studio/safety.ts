/** URL rules shared by blocks, rich text and the database mirror. */
export const SAFE_HOSTS=['www.landshopnigeria.com','landshopnigeria.com','portal.landshopnigeria.com','app.landshopnigeria.com','iwkfagzkogzidrbbezds.supabase.co'];
/** Links: site paths, #anchors, https, mailto, tel. */
export function safeLink(v:unknown):v is string{
 if(typeof v!=='string'||v.length>500)return false;if(v==='')return true;
 if(/^#[A-Za-z][\w-]{0,60}$/.test(v))return true;
 if(v.startsWith('/')&&!v.startsWith('//')&&!/[\\\x00-\x20"'<>]/.test(v))return true;
 try{const u=new URL(v);return ['https:','mailto:','tel:'].includes(u.protocol)&&!/[\s"'<>]/.test(v)}catch{return false}
}
/** Media: site paths or Landshop/Supabase-hosted https files. */
export function safeMedia(v:unknown):v is string{
 if(typeof v!=='string'||v.length>500)return false;if(v==='')return true;
 if(v.startsWith('/')&&!v.startsWith('//')&&/^\/[A-Za-z0-9._~\/%-]+$/.test(v))return true;
 try{const u=new URL(v);return u.protocol==='https:'&&SAFE_HOSTS.includes(u.hostname)&&!/[\s"'<>()]/.test(v)}catch{return false}
}
export function youTubeId(v:string){const m=v.match(/^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);return m?m[1]:null}
