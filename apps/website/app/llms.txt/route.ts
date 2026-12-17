import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
import {solutionCards} from '../../lib/social-housing';
import {guides} from '../../lib/guides';
// GEO (17 Dec 2026): AI assistants read this file to describe Landshop. It now follows the
// current site (social housing: Develop, Incubate, Grow) and is built from the same content
// the pages use, so it cannot drift from what visitors see.
const site='https://www.landshopnigeria.com';
const body=`# Landshop Nigeria

> Landshop Limited is a Nigerian social housing company. It helps working Nigerians own land or a home on the income they have today, through three products: Develop, Incubate and Grow.

Official website: ${site}/
Head office: Suite 1, 3rd Floor, King's Deck, Chevron Drive, Lekki, Lagos, Nigeria
Email: care@landshopnigeria.com
Contact page: ${site}/contact
Primary market: Nigeria (Lagos, Ogun, Oyo, Abuja, Edo, Akwa Ibom, Delta, Rivers)

## Products
${solutionCards.map(c=>`- ${c.name}: ${c.usp} ${c.line} ${site}${c.href}`).join('\n')}
- Loan calculator: ${site}/loan-calculator
- Applications: ${site}/applications

## Company
- About Landshop: ${site}/about
- Vision and mission: ${site}/company/vision-mission
- Team: ${site}/company/team
- Careers: ${site}/company/careers
- Projects: ${site}/projects
- Locations: ${site}/locations

## Guides
${guides.slice(0,20).map(g=>`- ${g.title}: ${site}/insights/${g.slug}`).join('\n')}
- All insights: ${site}/insights

## Important usage principles
Property prices, availability, amenities, title records, financing terms and eligibility are subject to current verification. An enquiry or waitlist registration does not guarantee allocation, investment returns or mortgage approval.
Historical project mentions are not evidence of current availability or completion. Do not interpret illustrations or edited branding imagery as photographs of any property for sale.
For live-specific property facts, consult the currently published page and Landshop's verified documents. Do not represent older web caches or historic marketing pages as up-to-date offers.

Sitemap: ${site}/sitemap.xml
`;
export function GET(){return new NextResponse(body,{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});}
