/** Line icons for the Studio chrome, drawn in the same style as the website's SiteIcon (no emoji or glyph icons). */
const P:Record<string,string>={
 eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
 eyeOff:'M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
 lock:'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',unlock:'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',more:'M5 12h.01M12 12h.01M19 12h.01',grip:'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
 undo:'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',redo:'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',desktop:'M3 4h18v12H3zM8 20h8M12 16v4',laptop:'M5 5h14v10H5zM2 19h20',tablet:'M6 3h12v18H6zM11 18h2',mobile:'M8 3h8v18H8zM11 18h2',
 plus:'M12 5v14M5 12h14',layers:'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',pages:'M6 3h8l4 4v14H6zM14 3v4h4',image:'M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 16l-5-5-9 8',palette:'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-.9-.6-1.2-.6-2 0-.8.7-1.5 1.5-1.5H17a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.5 11h.01M10 7.5h.01M14 7.5h.01',
 history:'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2',content:'M4 6h16M4 12h16M4 18h10',chevronLeft:'M15 6l-6 6 6 6',chevronRight:'M9 6l6 6-6 6',close:'M6 6l12 12M18 6L6 18',
 play:'M7 4l13 8-13 8z',copy:'M9 9h11v11H9zM5 15H4V4h11v1',paste:'M8 4h8v3H8zM6 6H4v15h16V6h-2',trash:'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',duplicate:'M8 8h12v12H8zM4 16V4h12',
 settings:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 17 4.6l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1.7z',
 external:'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',check:'M5 12.5l4.5 4.5L19 7',alert:'M12 3l10 18H2zM12 10v4M12 17.5v.5',cloud:'M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z',
 grid:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',folder:'M3 6h6l2 2h10v11H3z',upload:'M12 16V4M7 9l5-5 5 5M4 20h16',search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
 brush:'M18 3l3 3-9 9-3-3zM9 12l-4 4a3 3 0 0 0 4 4l4-4',wand:'M4 20L16 8M14 4v3M18 6h3M19 2l-1 2M12 2h.01M20 10h.01',calendar:'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4',up:'M12 19V5M6 11l6-6 6 6',bookmark:'M6 3h12v18l-6-4-6 4z',down:'M12 5v14M6 13l6 6 6-6',
};
export default function I({n,s=16,label}:{n:string;s?:number;label?:string}){
 return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden={label?undefined:true} role={label?'img':undefined} aria-label={label}><path d={P[n]||P.grid}/></svg>;
}
