import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {siteMediaCollections,safeSiteMedia,type SiteMediaCollection} from '../../../lib/site-media';
export async function GET(request:NextRequest){
 const collection=request.nextUrl.searchParams.get('collection') as SiteMediaCollection;
 if(!siteMediaCollections.includes(collection))return NextResponse.json([],{status:400});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)return NextResponse.json([]);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.from('landshop_site_media_items').select('id,kind,url,caption').eq('collection',collection).eq('active',true).order('position').order('created_at').limit(200);
 const items=(data||[]).filter(safeSiteMedia);
 return NextResponse.json(error?[]:items,{headers:{'Cache-Control':error?'no-store':'public, max-age=30, s-maxage=30','X-Content-Type-Options':'nosniff'}});
}
