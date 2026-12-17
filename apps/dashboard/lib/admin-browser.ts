'use client';
import {createBrowserClient} from '@supabase/ssr';
// Browser client for admin actions. Row level security and SECURITY DEFINER
// checks (landshop_is_management) decide what each signed-in account may change.
export function adminBrowserClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw Error('Admin database configuration is missing');
 return createBrowserClient(url,key,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',secure:true,sameSite:'lax'}});
}
