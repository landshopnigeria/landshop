import Link from 'next/link';
import ApprovedArrow from '../../../components/ApprovedArrow';
import {companyLinks} from '../../../lib/social-housing';
export const metadata={alternates:{canonical:'/company/vision-mission'},title:'Vision and Mission | Landshop',description:'A Nigeria where every working family owns a home.'};
export default function Page(){return <main className="ls-sh-page">
 <section className="ls-sh-hero compact"><div className="ls-sh-wrap">
  <p className="ls-sh-crumbs"><Link href="/">Home</Link> / Company / Vision and mission</p>
  <p className="ls-sh-kicker">COMPANY</p><h1>Vision and mission</h1>
 </div></section>
 <section className="ls-sh-section"><div className="ls-sh-wrap">
  <div className="ls-sh-statement"><article><small>OUR VISION</small><h2>A Nigeria where every working family owns a home.</h2></article>
   <article><small>OUR MISSION</small><h2>To make home ownership possible on everyday income, through small slots, long payment plans and fair mortgages.</h2></article></div>
  <nav className="ls-sh-company-links" aria-label="Company">{companyLinks.filter(l=>l.href!=='/company/vision-mission').map(l=><Link key={l.href} href={l.href}><span><strong>{l.title}</strong><span>{l.description}</span></span><ApprovedArrow/></Link>)}</nav>
 </div></section>
</main>}
