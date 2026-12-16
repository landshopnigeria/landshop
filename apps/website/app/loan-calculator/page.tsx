import Link from 'next/link';
import {LoanCalculator} from '../../components/SocialHousing';
export const metadata={alternates:{canonical:'/loan-calculator'},title:'Loan Calculator | Can You Own a Home?',description:'Take the Landshop mortgage test: see your 20% down payment, monthly repayment and years to pay at 9% a year.'};
export default function Page(){return <main className="ls-sh-page">
 <section className="ls-sh-hero compact"><div className="ls-sh-wrap">
  <p className="ls-sh-crumbs"><Link href="/">Home</Link> / Loan calculator</p>
  <p className="ls-sh-kicker">MORTGAGE TEST</p>
  <h1>Can you own a home?</h1>
  <p className="ls-sh-hero-line">See your down payment, your monthly repayment and how many years you can pay, in one minute.</p>
 </div></section>
 <section className="ls-sh-section"><div className="ls-sh-wrap">
  <LoanCalculator/>
  <p className="ls-sh-note">Figures are estimates at 9% a year. Living Trust Mortgage Bank confirms the final rate, term and approval.</p>
 </div></section>
</main>}
