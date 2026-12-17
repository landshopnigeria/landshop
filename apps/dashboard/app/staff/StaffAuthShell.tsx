import type {ReactNode} from 'react';
const main='https://www.landshopnigeria.com';
export function StaffAuthLogo(){return <a className="lsa-form-logo" href={main} aria-label="Landshop official website"><img src="/media/logo-transparent.png" alt="Landshop — Grow Invest Develop" width={164} height={82}/></a>}
// Staff sign-in and sign-up show only the form: no website header or footer (owner rule, 17 Dec 2026).
// If a header or footer is ever needed here, it must be the homepage one (apps/website/components/SiteHeader + SiteFooter).
export default function StaffAuthShell({children}:{children:ReactNode}){return <div className="lsa-root lsa-form-only"><main className="lsa-main">{children}</main></div>}
