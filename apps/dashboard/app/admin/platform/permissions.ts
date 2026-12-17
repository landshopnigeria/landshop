import type {SupabaseClient} from '@supabase/supabase-js';
/** The signed-in staff member's effective permission keys (empty when the platform update is not live). */
export async function myPermissions(db:SupabaseClient){
 const {data,error}=await db.rpc('landshop_my_permissions');
 return {perms:new Set<string>(Array.isArray(data)?data as string[]:[]),ready:!error,error:error?.message||''};
}
