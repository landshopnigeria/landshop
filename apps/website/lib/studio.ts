/**
 * Server-side reads for Landshop Visual Studio. Uses the public, read-only database functions
 * (studio_public_*), so only published content is ever returned.
 */
import {cleanTree,cleanSeo,type StudioNode,type SeoFields,type Placement} from '../../../packages/shared/studio/schema';
import {cleanTokens,type Tokens} from '../../../packages/shared/studio/styles';
import type {CmsData} from '../../../packages/shared/studio/Renderer';
export type StudioDoc={id:string;kind:'page'|'section'|'global'|'tokens';title:string;route:string|null;placement:Placement|null;seo:SeoFields;tree:StudioNode[]};
export type StudioBundle={page:StudioDoc|null;sections:StudioDoc[];globals:Record<string,StudioNode[]>;tokens:Tokens|null;cms:CmsData};
const env=()=>({url:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY});
/** revalidate 0 = always read fresh, so a publish in Visual Studio shows on the next page load. */
async function rpc<T>(fn:string,args:Record<string,unknown>,revalidate=0):Promise<T|null>{
 const {url,key}=env();if(!url||!key)return null;
 try{const r=await fetch(url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args),...(revalidate>0?{next:{revalidate}}:{cache:'no-store' as const}),signal:AbortSignal.timeout(6000)});
  if(!r.ok)return null;return await r.json() as T}catch{return null}
}
type Row={id:string;kind:string;title:string;route:string|null;placement:Placement|null;seo:unknown;tree:unknown};
const pick=(r:{title:string;data:Record<string,unknown>})=>r.data;
export async function studioBundle(route:string):Promise<StudioBundle>{
 const [rows,faqs,testimonials]=await Promise.all([rpc<Row[]>('studio_public_documents',{p_route:route},0),rpc<{title:string;data:Record<string,unknown>}[]>('studio_public_collection',{p_collection:'faqs'},0),rpc<{title:string;data:Record<string,unknown>}[]>('studio_public_collection',{p_collection:'testimonials'},0)]);
 const docs:StudioDoc[]=(rows||[]).map(r=>({id:r.id,kind:r.kind as StudioDoc['kind'],title:r.title,route:r.route,placement:r.placement,seo:cleanSeo(r.seo),tree:r.kind==='tokens'?[]:cleanTree(r.tree)}));
 const tokensRow=(rows||[]).find(r=>r.kind==='tokens');
 return {page:docs.find(d=>d.kind==='page'&&d.route===route)||null,sections:docs.filter(d=>d.kind==='section'),
  globals:Object.fromEntries(docs.filter(d=>d.kind==='global').map(d=>[d.id,d.tree])),tokens:tokensRow?cleanTokens(tokensRow.tree):null,
  cms:{faqs:(faqs||[]).map(f=>({title:f.title,body:String(pick(f).body||'').slice(0,4000)})),testimonials:(testimonials||[]).map(t=>({quote:String(pick(t).quote||'').slice(0,2000),name:t.title,location:String(pick(t).location||'').slice(0,200),image:typeof pick(t).image==='string'?String(pick(t).image):undefined}))}};
}
export async function studioRoutes(){return (await rpc<{route:string;title:string;updated_at:string}[]>('studio_public_routes',{},300))||[]}
let redirectCache:{at:number;rows:{from_path:string;to_path:string;code:number}[]}={at:0,rows:[]};
/** Managed redirects, cached for a minute in each server process. */
export async function studioRedirects(){
 if(Date.now()-redirectCache.at<60000)return redirectCache.rows;
 const rows=await rpc<{from_path:string;to_path:string;code:number}[]>('studio_public_redirects',{},60);
 redirectCache={at:Date.now(),rows:Array.isArray(rows)?rows:redirectCache.rows};return redirectCache.rows;
}
