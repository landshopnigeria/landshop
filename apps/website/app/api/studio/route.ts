import {NextRequest,NextResponse} from 'next/server';
import {publicContentRoute} from '../../../../../packages/shared/content-model';
import {studioBundle} from '../../../lib/studio';
/** Published Visual Studio sections, global components, design tokens and CMS lists for one page. */
export async function GET(request:NextRequest){
 const route=request.nextUrl.searchParams.get('route')||'/';
 if(!publicContentRoute(route))return NextResponse.json({sections:[],globals:{},tokens:null,cms:{}});
 const b=await studioBundle(route);
 return NextResponse.json({sections:b.sections,globals:b.globals,tokens:b.tokens,cms:b.cms},{headers:{'Cache-Control':'public, max-age=15, s-maxage=15','X-Content-Type-Options':'nosniff'}});
}
