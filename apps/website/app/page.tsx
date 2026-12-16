import {preload} from 'react-dom';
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
 // Discover the real first-slide image before loading the interactive carousel.
 preload('/owner/2026/famous-gardens-homepage-2026-11-desktop.jpg',{as:'image',fetchPriority:'high'});
 return <Homepage featured={[]}/>;
}
