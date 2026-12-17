import type {SupabaseClient} from '@supabase/supabase-js';
/** Destination only. Every page/API retains its own database authorization. */
export async function accountHome(db:SupabaseClient,user:{id:string;user_metadata?:Record<string,unknown>},knownState?:string|null){
 // Speed round (17 Dec 2026): four checks used to run one after another on every sign-in and
 // dashboard load. Independent checks now run together: two short rounds instead of four.
 // The server claims only a prior Owner assignment matched to confirmed Auth email; the claim
 // still finishes before the management check reads it.
 const [stateResult]=await Promise.all([
  knownState?Promise.resolve({data:knownState}):db.rpc('landshop_my_account_state'),
  db.rpc('landshop_claim_management_assignment')
 ]);
 const state=stateResult.data;
 if(state==='suspended'||state==='archived')return '/account-unavailable';
 const [{data:management,error},{data:staff}]=await Promise.all([
  db.rpc('landshop_is_management',{p_user:user.id}),
  db.from('landshop_staff_profiles').select('user_id').eq('user_id',user.id).maybeSingle()
 ]);
 if(!error&&management===true)return '/admin';
 return staff||user.user_metadata?.staff_signup===true?'/staff':'/dashboard';
}
