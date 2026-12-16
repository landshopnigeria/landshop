'use client';
import {createContext,useContext,type ComponentProps,type ReactNode} from 'react';
import Link from 'next/link';

/**
 * Owner round 6 (16 Dec 2026): the homepage header and footer appear on every page, including
 * the portal. On the website the origin is empty, so links stay relative and use client navigation.
 * The portal wraps the same header and footer in SiteOriginProvider so their links open the website.
 */
const SiteOrigin=createContext('');
export function SiteOriginProvider({origin,children}:{origin:string;children:ReactNode}){return <SiteOrigin.Provider value={origin}>{children}</SiteOrigin.Provider>}
export function useSiteOrigin(){return useContext(SiteOrigin)}
export default function SiteLink({href,...props}:ComponentProps<typeof Link>){
 const origin=useContext(SiteOrigin);
 if(origin&&typeof href==='string'&&href.startsWith('/'))return <a href={origin+href} {...(props as ComponentProps<'a'>)}/>;
 return <Link href={href} {...props}/>;
}
