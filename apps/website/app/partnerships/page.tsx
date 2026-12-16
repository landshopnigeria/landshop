import {redirect} from 'next/navigation';
// Owner (16 Dec 2026, round 3): Partnerships opens the original Contact Us page,
// whose form now carries the realtor network fields and the Join the network button.
export default function Page(){redirect('/contact#enquiry')}
