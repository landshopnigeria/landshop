import {NextResponse} from 'next/server';
export function middleware(){const r=NextResponse.next();r.headers.set('Cache-Control','private, no-cache, no-store, max-age=0, must-revalidate');return r}
export const config={matcher:['/((?!_next/|api/|owner/|estates/|media/|brand/|about/.*\\.webp|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml|webmanifest|mp4)$).*)']};
