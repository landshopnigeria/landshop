import {NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {teamFromRows} from '../../../lib/team';
/** Team members managed in the admin CMS (owner round 8). Empty list = use the built-in placeholders. */
export async function GET(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)return NextResponse.json([]);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.from('landshop_site_team_members').select('name,role,bio,photo_url,linkedin_url,x_url,instagram_url').eq('active',true).order('position').order('created_at').limit(60);
 return NextResponse.json(error?[]:teamFromRows(data||[]),{headers:{'Cache-Control':error?'no-store':'public, max-age=30, s-maxage=30','X-Content-Type-Options':'nosniff'}});
}
