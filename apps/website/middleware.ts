import {NextResponse,type NextRequest,type NextFetchEvent} from 'next/server';
// Redirects managed in Visual Studio (table studio_redirects), cached for a minute per server process.
// Never blocks a page: the last known list is used while a refresh runs in the background.
let cache:{at:number;map:Map<string,{to:string;code:number}>}={at:0,map:new Map()};let refreshing:Promise<void>|null=null;
function refresh(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key){cache={at:Date.now(),map:new Map()};return null}
 cache={...cache,at:Date.now()};
 refreshing=fetch(url+'/rest/v1/rpc/studio_public_redirects',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(2500)})
  .then(r=>r.ok?r.json():null).then((rows:{from_path:string;to_path:string;code:number}[]|null)=>{if(Array.isArray(rows))cache={at:Date.now(),map:new Map(rows.filter(x=>typeof x.from_path==='string'&&typeof x.to_path==='string').map(x=>[x.from_path.replace(/\/$/,'')||'/',{to:x.to_path,code:[301,302,307,308].includes(x.code)?x.code:301}]))}})
  .catch(()=>{}).finally(()=>{refreshing=null});
 return refreshing;
}
export function middleware(request:NextRequest,event:NextFetchEvent){
 const path=request.nextUrl.pathname.replace(/\/$/,'')||'/';
 if(!refreshing&&Date.now()-cache.at>60000){const p=refresh();if(p)event.waitUntil(p)}
 const hit=cache.map.get(path);
 if(hit){const dest=hit.to.startsWith('/')?new URL(hit.to,request.url):new URL(hit.to);if(dest.pathname!==request.nextUrl.pathname||dest.host!==request.nextUrl.host)return NextResponse.redirect(dest,hit.code)}
 const r=NextResponse.next();r.headers.set('Cache-Control','private, no-cache, no-store, max-age=0, must-revalidate');return r;
}
export const config={matcher:['/((?!_next/|api/|owner/|estates/|media/|brand/|about/.*\\.webp|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml|webmanifest|mp4)$).*)']};
