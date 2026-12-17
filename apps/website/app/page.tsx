import {heroSlides} from '../lib/social-housing';
import Homepage from '../components/LandshopHome';
import './home-approved-reference.css';
export const dynamic='force-dynamic';
export const metadata={
 title:'Landshop Nigeria | Social Housing for Every Nigerian',
 description:'Three ways to own a home on the income you have today: Develop from 1% down, Incubate shared ownership and Grow mortgages from 20% down.',
 alternates:{canonical:'/'},
 openGraph:{title:'Landshop Nigeria | Social Housing for Every Nigerian',url:'https://www.landshopnigeria.com/',
 description:'Affordable ways to own land and a home, from one slot to a 20% mortgage.'}
};
export default function Page(){
 // Speed round (17 Dec 2026): the first hero photo is the largest thing on screen (LCP).
 // It was never announced early (and a different, unused photo was), so the browser found it late.
 // These links go into <head> and fetch the real first slide first, per screen size.
 const first=heroSlides[0];
 return <>
  {first.image===first.mobileImage?<link rel="preload" as="image" href={first.image} fetchPriority="high"/>:<>
   <link rel="preload" as="image" href={first.mobileImage} media="(max-width: 700px)" fetchPriority="high"/>
   <link rel="preload" as="image" href={first.image} media="(min-width: 701px)" fetchPriority="high"/>
  </>}
  <Homepage featured={[]}/>
 </>;
}
