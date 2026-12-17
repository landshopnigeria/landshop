import {NextResponse,type NextRequest} from 'next/server';
// Redirects managed in Visual Studio (table studio_redirects), cached for a minute per server process.
let cache:{at:number;map:Map<string,{to:string;code:number}>}={at:0,map:new Map()};
async function redirects(){
 if(Date.now()-cache.at<60000)return cache.map;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key){cache={at:Date.now(),map:new Map()};return cache.map}
 try{const r=await fetch(url+'/rest/v1/rpc/studio_public_redirects',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(2500)});
  const rows=r.ok?await r.json() as {from_path:string;to_path:string;code:number}[]:[];
  cache={at:Date.now(),map:new Map((Array.isArray(rows)?rows:[]).filter(x=>typeof x.from_path==='string'&&typeof x.to_path==='string').map(x=>[x.from_path.replace(/\/$/,'')||'/',{to:x.to_path,code:[301,302,307,308].includes(x.code)?x.code:301}]))};
 }catch{cache={at:Date.now(),map:cache.map}}
 return cache.map;
}
export async function middleware(request:NextRequest){
 const path=request.nextUrl.pathname.replace(/\/$/,'')||'/';
 const hit=(await redirects()).get(path);
 if(hit){const dest=hit.to.startsWith('/')?new URL(hit.to,request.url):new URL(hit.to);if(dest.pathname!==request.nextUrl.pathname||dest.host!==request.nextUrl.host)return NextResponse.redirect(dest,hit.code)}
 const r=NextResponse.next();r.headers.set('Cache-Control','private, no-cache, no-store, max-age=0, must-revalidate');return r;
}
export const config={matcher:['/((?!_next/|api/|owner/|estates/|media/|brand/|about/.*\\.webp|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml|webmanifest|mp4)$).*)']};
