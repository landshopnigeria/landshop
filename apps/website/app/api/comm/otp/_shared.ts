// Shared server code for the one-time code endpoints. Service role only, never sent to the browser.
import {createClient} from '@supabase/supabase-js';
export const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export const PURPOSES=new Set(['form_verify','signup','application','contact','inspection','account_change']);
export function serviceDb(){
 const url=process.env.LANDSHOP_SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.LANDSHOP_SUPABASE_SECRET_KEY||process.env.LANDSHOP_SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))return null;
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
export function clientIp(request:Request){
 return (request.headers.get('cf-connecting-ip')||request.headers.get('x-real-ip')||request.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,64);
}
// Per-process burst guard on top of the database limits.
const hits=new Map<string,number[]>();
export function burst(key:string,max:number,windowMs:number){
 const now=Date.now(),list=(hits.get(key)||[]).filter(t=>now-t<windowMs);
 if(list.length>=max)return false;
 list.push(now);hits.set(key,list);if(hits.size>5000)hits.clear();return true;
}
export async function readJson(request:Request){
 if(!(request.headers.get('content-type')||'').includes('application/json'))return null;
 if(Number(request.headers.get('content-length')||0)>2048)return null;
 try{return await request.json()}catch{return null}
}
