import {headers} from 'next/headers';
/**
 * Speed round (17 Dec 2026). The middleware already verifies every protected request with
 * Supabase Auth (getUser), the account state and, for /admin, landshop_is_management.
 * Pages used to repeat those same network checks one after another, so every click waited
 * for 6-7 round trips to Supabase. The middleware now hands its verified result to the page
 * in request headers. Two safeguards make those headers trustworthy:
 *  1. the middleware deletes any x-ls-verified-* header a browser sends, on every request;
 *  2. the headers carry a random proof created inside this server process, which a browser
 *     cannot know. Without a matching proof the page falls back to its own full checks.
 * Database access still runs with the user's own JWT, so row-level security is unchanged.
 */
const KEY='__landshopMiddlewareProof';
export const VERIFIED_HEADERS=['x-ls-mw-proof','x-ls-verified-user','x-ls-verified-email','x-ls-verified-state','x-ls-verified-management','x-ls-verified-members'] as const;
export function middlewareProof():string{
 const g=globalThis as unknown as Record<string,string|undefined>;
 if(!g[KEY])g[KEY]=crypto.randomUUID();
 return g[KEY] as string;
}
export type VerifiedRequest={id:string;email:string;state:string|null;management:boolean;
 /** Active memberships in Landshop organisations, read by the middleware for /admin requests. */
 landshopMembers:{organization_id:string;role:string}[]|null};
export async function verifiedFromMiddleware():Promise<VerifiedRequest|null>{
 try{
  const h=await headers();
  const proof=h.get('x-ls-mw-proof'),expected=(globalThis as unknown as Record<string,string|undefined>)[KEY];
  if(!proof||!expected||proof!==expected)return null;
  const id=h.get('x-ls-verified-user');
  if(!id)return null;
  let landshopMembers:VerifiedRequest['landshopMembers']=null;
  const members=h.get('x-ls-verified-members');
  if(members){try{const parsed=JSON.parse(decodeURIComponent(members));if(Array.isArray(parsed))landshopMembers=parsed.filter(m=>m&&typeof m.organization_id==='string'&&typeof m.role==='string')}catch{landshopMembers=null}}
  return {id,email:decodeURIComponent(h.get('x-ls-verified-email')||''),state:h.get('x-ls-verified-state'),management:h.get('x-ls-verified-management')==='1',landshopMembers};
 }catch{return null}
}
