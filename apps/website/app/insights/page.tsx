import {guides} from '../../lib/guides';
import V22InsightsList from '../../components/V22InsightsList';
export const metadata={alternates:{canonical:'/insights'},title:'Insights | Articles and Housing Guides',description:'Landshop articles and housing guides on owning land and a home in Nigeria, mortgages, locations and everyday living.'};
// Owner (16 Dec 2026, round 3): the Insights page shows only the category filter
// and the article cards, between the global header and the newsletter and footer.
export default async function Insights({searchParams}:{searchParams:Promise<{category?:string}>}){const {category}=await searchParams;
 return <main className="r3-insights v22-root">
  <V22InsightsList articles={guides.map(g=>({slug:g.slug,title:g.title,category:g.category,summary:g.summary,image:g.image,imageAlt:g.imageAlt,readingMinutes:g.readingMinutes,tags:g.tags}))} initialCategory={category||'All'}/>
 </main>;
}
