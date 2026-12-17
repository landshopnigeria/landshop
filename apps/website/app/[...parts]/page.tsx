import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import LandshopEditorialPage,{hasEditorialPage,editorialMetadata} from '../../components/LandshopEditorialPage';
import StudioRenderer from '../../../../packages/shared/studio/Renderer';
import {studioBundle} from '../../lib/studio';
import {studioRoute} from '../../../../packages/shared/studio/schema';
// Visual Studio pages are read at request time so a publish shows straight away (cached 15 s).
export const dynamic='force-dynamic';
export async function generateMetadata({params}:{params:Promise<{parts:string[]}>}):Promise<Metadata>{
 const {parts}=await params;const path='/'+parts.join('/');
 if(hasEditorialPage(path))return editorialMetadata(path);
 if(!studioRoute(path))return {};
 const {page}=await studioBundle(path);if(!page)return {};
 const s=page.seo;
 return {title:s.title||page.title,description:s.description,alternates:s.canonical?{canonical:s.canonical}:undefined,robots:s.noindex?{index:false,follow:true}:undefined,
  openGraph:{title:s.title||page.title,description:s.description,images:s.ogImage?[{url:s.ogImage}]:undefined,url:path}};
}
export default async function Editorial({params}:{params:Promise<{parts:string[]}>}){
 const {parts}=await params;const path='/'+parts.join('/');
 if(hasEditorialPage(path))return <LandshopEditorialPage path={path}/>;
 if(!studioRoute(path))notFound();
 const b=await studioBundle(path);if(!b.page)notFound();
 return <main className="ls-studio-page" data-studio-page={b.page.id}><StudioRenderer tree={b.page.tree} tokens={b.tokens??undefined} cms={b.cms} globals={b.globals} trusted/></main>;
}
