'use client';
import {createBrowserClient} from '@supabase/ssr';
/** Browser client for the signed-in customer. RLS and SECURITY DEFINER functions decide what it may read or change. */
let client:ReturnType<typeof createBrowserClient>|null=null;
export function customerDb(){
 if(client)return client;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw Error('Customer portal configuration is missing');
 client=createBrowserClient(url,key,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',secure:true,sameSite:'lax'}});
 return client;
}
/** Turns a database error into a sentence a customer can act on. */
export function friendly(e:unknown){
 const m=e instanceof Error?e.message:typeof e==='object'&&e&&'message' in e?String((e as {message:unknown}).message):String(e);
 if(/JWT|Authentication required|not authenticated/i.test(m))return 'Your session has ended. Sign in again and retry.';
 if(/Failed to fetch|NetworkError|network/i.test(m))return 'Connection problem. Check your internet and try again.';
 if(/function .* does not exist|schema cache/i.test(m))return 'This feature is being switched on. Please try again later.';
 return m.replace(/^.*?ERROR:\s*/,'');
}
