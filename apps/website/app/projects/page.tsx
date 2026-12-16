import Link from 'next/link';
import {ProjectsByState} from '../../components/SocialHousing';
import {estatePortfolio} from '../../lib/estate-portfolio';
/* Owner archive photos stay visible and labelled as historical, never as current availability. */
const archive=[
 {src:'/owner/2026/merit-park-archival-signage.jpg',caption:'Merit Park, historical archive photo of the original estate signage'},
 {src:'/media/maiyegun0.webp',caption:'Maiyegun Beach Estate, historical archive photo'},
 ...estatePortfolio.map(e=>e.images.find(i=>i.kind==='archive-photo')).filter((i):i is NonNullable<typeof i>=>Boolean(i)).map(i=>({src:i.src,caption:i.caption}))
];
export const metadata={alternates:{canonical:'/projects'},title:'Landshop Projects | Houses and Land by State',description:'See Landshop houses and land by state: Famous Gardens, Maiyegun Beach Estate, Blue Diamonds, Merit Park and Green Island.'};
export default function Projects(){return <main className="ls-sh-page">
 <section className="ls-sh-hero compact"><div className="ls-sh-wrap">
  <p className="ls-sh-crumbs"><Link href="/">Home</Link> / Projects</p>
  <p className="ls-sh-kicker">OUR PROJECTS</p>
  <h1>Houses and land you can own.</h1>
  <p className="ls-sh-hero-line">Pick a state to see what is available. Every card shows the type, status and price.</p>
 </div></section>
 <section className="ls-sh-section"><div className="ls-sh-wrap"><ProjectsByState/></div></section>
 <section className="ls-sh-section soft" aria-labelledby="ls-archive-title"><div className="ls-sh-wrap">
  <div className="ls-sh-head"><div><p className="ls-sh-kicker">FROM OUR ARCHIVE</p><h2 id="ls-archive-title">Where we have built.</h2><p>Historical archive photos from our estates. They do not show current availability.</p></div></div>
  <div className="ls-sh-archive">{archive.map(a=><figure key={a.src}><img src={a.src} alt={a.caption} loading="lazy" decoding="async"/><figcaption>{a.caption}</figcaption></figure>)}</div>
 </div></section>
</main>}
