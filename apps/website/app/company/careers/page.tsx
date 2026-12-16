import Link from 'next/link';
import {careContact} from '../../../lib/social-housing';
export const metadata={alternates:{canonical:'/company/careers'},title:'Careers | Landshop',description:'Help more Nigerians own a home. Open roles at Landshop.'};
export default function Page(){return <main className="ls-sh-page">
 <section className="ls-sh-hero compact"><div className="ls-sh-wrap">
  <p className="ls-sh-crumbs"><Link href="/">Home</Link> / Company / Careers</p>
  <p className="ls-sh-kicker">CAREERS</p><h1>Work with us.</h1>
  <p className="ls-sh-hero-line">Help more Nigerians own a home. Each open role has an Apply button that opens an email to our team.</p>
 </div></section>
 <section className="ls-sh-section"><div className="ls-sh-wrap">
  <div className="ls-sh-empty"><h2>No open roles right now.</h2><p>New roles are posted here. You can still send us your CV.</p>
   <a className="ls-sh-btn ls-sh-btn-primary" href={'mailto:'+careContact.email+'?subject=Careers%20at%20Landshop'}>Send my CV</a></div>
 </div></section>
</main>}
