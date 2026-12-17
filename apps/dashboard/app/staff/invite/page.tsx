import type {Metadata} from 'next';
import StaffAuthShell from '../StaffAuthShell';
import AcceptInvite from './AcceptInvite';
export const metadata:Metadata={title:'Team invitation | Landshop',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default function Page(){return <StaffAuthShell><AcceptInvite/></StaffAuthShell>}
