import {NextRequest,NextResponse} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import qrcode from 'qrcode-generator';

/**
 * Authenticated, on-demand QR generation for the signed-in member's own referral link.
 * Drawn locally as SVG (no third-party QR service sees the link). Never reveals another member's code.
 */
export async function GET(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return NextResponse.json({error:'Unavailable'},{status:503});
 const response=NextResponse.next();
 const db=createServerClient(url,key,{
  cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true},
  cookies:{getAll(){return request.cookies.getAll()},setAll(changes){changes.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}
 });
 const {data:{user}}=await db.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in to access your referral QR'},{status:401});
 const {data}=await db.from('referral_codes').select('code').eq('user_id',user.id).maybeSingle();
 if(!data?.code)return NextResponse.json({error:'Referral code unavailable'},{status:404});
 const invite='https://portal.landshopnigeria.com/?mode=signup&ref='+encodeURIComponent(data.code);
 const qr=qrcode(0,'M');qr.addData(invite);qr.make();
 const n=qr.getModuleCount(),m=4,size=n+m*2;let d='';
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))d+='M'+(c+m)+' '+(r+m)+'h1v1h-1z';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" width="600" height="600" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="'+d+'" fill="#073f34"/></svg>';
 const download=request.nextUrl.searchParams.get('download')==='1';
 const out=new NextResponse(svg,{status:200,headers:{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'",'Content-Disposition':(download?'attachment':'inline')+'; filename="Landshop-'+data.code+'-Referral-QR.svg"'}});
 for(const cookie of response.cookies.getAll())out.cookies.set(cookie);
 return out;
}
