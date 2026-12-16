'use client';
import type {ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {SiteOriginProvider} from '../../website/components/SiteLink';

/** Owner round 6 (16 Dec 2026): the portal uses the website's homepage header and footer.
 *  The installed mobile app keeps its own app shell. */
export default function PortalChrome({header,footer,children}:{header:ReactNode;footer:ReactNode;children:ReactNode}){
 const path=usePathname()||'/';
 if(path.startsWith('/mobile-app')||path.startsWith('/auth/'))return <>{children}</>;
 return <SiteOriginProvider origin="https://www.landshopnigeria.com"><div className="ls-portal-chrome">{header}</div>{children}<div className="ls-portal-chrome ls-portal-footer">{footer}</div></SiteOriginProvider>;
}
