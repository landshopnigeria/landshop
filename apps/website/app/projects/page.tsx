import {ProjectsByState} from '../../components/SocialHousing';
import ArchiveCarousel from '../../components/ArchiveCarousel';
export const metadata={alternates:{canonical:'/projects'},title:'Landshop Projects | Houses and Land by State',description:'See Landshop houses and land by state: Famous Gardens, Maiyegun Beach Estate, Blue Diamonds, Merit Park and Green Island.'};
export default function Projects(){return <main className="ls-sh-page">
 <section className="ls-sh-hero compact"><div className="ls-sh-wrap">
  <p className="ls-sh-kicker">OUR PROJECTS</p>
  <h1>Houses and land you can own.</h1>
  <p className="ls-sh-hero-line">Pick a state to see what is available. Every card shows the type, status and price.</p>
 </div></section>
 <section className="ls-sh-section"><div className="ls-sh-wrap"><ProjectsByState/></div></section>
 <section className="ls-sh-section r3-black" aria-labelledby="ls-archive-title"><div className="ls-sh-wrap">
  <div className="ls-sh-head"><div><p className="ls-sh-kicker">FROM OUR ARCHIVE</p><h2 id="ls-archive-title">Where we have built.</h2></div></div>
  <ArchiveCarousel/>
 </div></section>
</main>}
