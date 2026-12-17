import type {SupabaseClient,User} from '@supabase/supabase-js';
/**
 * Speed round (17 Dec 2026). In the browser, auth.getUser() makes a network call to Supabase
 * Auth every time, so each "Save & Next", upload or save button waited for an extra round trip.
 * The signed-in user is already known locally from the session, which Supabase refreshes
 * automatically. The database and storage still check the session token on every request
 * (row-level security), so this changes speed, not who may read or write.
 * Use only in browser components; server code keeps auth.getUser().
 */
export async function sessionUser(db:SupabaseClient):Promise<{data:{user:User|null};error:Error|null}>{
 const {data,error}=await db.auth.getSession();
 return {data:{user:data.session?.user??null},error:error??null};
}
