import Link from 'next/link';
import {PartnershipsForm} from '../../components/SocialHousing';
export const metadata={alternates:{canonical:'/partnerships'},title:'Partnerships | Join the Landshop Realtor Network',description:'Join the Landshop realtor network and help more Nigerians own a home.'};
export default function Page(){return <main className="ls-sh-page">
 <section className="ls-sh-hero"><div className="ls-sh-wrap ls-sh-hero-grid">
  <div>
   <p className="ls-sh-crumbs"><Link href="/">Home</Link> / Partnerships</p>
   <p className="ls-sh-kicker">REALTOR NETWORK</p>
   <h1>Grow with Landshop.</h1>
   <p className="ls-sh-hero-line">Join our realtor network and help more Nigerians own a home. Tell us who you are and what you do, and our partnerships team will reach out.</p>
  </div>
  <PartnershipsForm/>
 </div></section>
</main>}
