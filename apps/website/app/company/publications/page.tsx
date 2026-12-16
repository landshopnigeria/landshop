import Link from 'next/link';
export const metadata={alternates:{canonical:'/company/publications'},title:'Publications | Landshop',description:'Landshop reports and press releases.'};
export default function Page(){return <main className="ls-sh-page">
 <section className="ls-sh-hero compact"><div className="ls-sh-wrap">
  <p className="ls-sh-crumbs"><Link href="/">Home</Link> / Company / Publications</p>
  <p className="ls-sh-kicker">PUBLICATIONS</p><h1>Reports and press releases.</h1>
  <p className="ls-sh-hero-line">Each publication opens as a PDF.</p>
 </div></section>
 <section className="ls-sh-section"><div className="ls-sh-wrap">
  <div className="ls-sh-empty"><h2>Publications are coming soon.</h2><p>Our first reports and press releases will appear here. For press enquiries, <Link href="/contact">contact us</Link>.</p></div>
 </div></section>
</main>}
