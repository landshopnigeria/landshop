import {socialLinks,type SocialPlatform} from '../lib/social-links';

// Simple monochrome platform marks (24×24 viewBox), drawn in currentColor.
export const socialIconPaths:Record<SocialPlatform,string>={
 facebook:'M14 8h2.5V4.5H14c-2.5 0-4 1.6-4 4.1V11H7.5v3.5H10V21h3.6v-6.5h2.6l.5-3.5h-3.1V9c0-.6.4-1 1-1Z',
 instagram:'M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H8Zm4 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm4.6-3.9a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
 x:'M4 4h4.6l3.7 5.1L16.6 4h2.6l-5.7 6.6L20 20h-4.6l-4-5.5L6.7 20H4.1l6.1-7L4 4Zm3 1.6 9.2 12.8h1.3L8.4 5.6H7Z',
 pinterest:'M12 3a9 9 0 0 0-3.3 17.4c0-.8 0-1.8.2-2.6l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.5 1.8-2.5.9 0 1.3.6 1.3 1.4 0 .9-.5 2.1-.8 3.3-.2 1 .5 1.8 1.5 1.8 1.8 0 3-2.3 3-5 0-2.1-1.4-3.6-3.9-3.6-2.9 0-4.6 2.1-4.6 4.5 0 .8.2 1.4.6 1.9.2.2.2.3.1.5l-.2.8c0 .2-.2.3-.4.2-1.2-.5-1.8-1.9-1.8-3.4 0-2.6 2.2-5.6 6.5-5.6 3.5 0 5.7 2.5 5.7 5.2 0 3.6-2 6.2-4.9 6.2-1 0-1.9-.5-2.2-1.1l-.6 2.4c-.2.8-.7 1.7-1 2.3A9 9 0 1 0 12 3Z',
 tiktok:'M16.5 3c.3 2.2 1.6 3.6 3.5 3.8v3c-1.3.1-2.5-.3-3.6-1v6.1c0 3.2-2.4 5.6-5.5 5.6S5.5 18.2 5.5 15.1s2.6-5.6 5.8-5.4v3.1c-1.4-.3-2.7.8-2.7 2.3 0 1.3 1 2.4 2.4 2.4 1.5 0 2.5-1.1 2.5-2.8V3h3Z',
 linkedin:'M5 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM3.3 9h3.4v11H3.3V9Zm5.5 0h3.3v1.5c.5-.9 1.6-1.8 3.4-1.8 3.5 0 4.2 2.3 4.2 5.3v6H16.3v-5.3c0-1.3 0-2.9-1.8-2.9s-2.1 1.4-2.1 2.8V20H8.8V9Z'
};

/** Replaces the former top-strip slogan; keeps the strip's existing slot and height. */
export default function SocialLinks(){
 const circle={display:'inline-grid',placeItems:'center',width:26,height:26,borderRadius:'50%',background:'rgba(255,255,255,.14)',color:'#fff'} as const;
 return <ul className="ls-tagline ls-social-links" aria-label="Landshop on social media"
  style={{display:'flex',alignItems:'center',gap:8,margin:0,padding:0,listStyle:'none'}}>
  {socialLinks.map(s=>{
   const icon=<svg aria-hidden="true" viewBox="0 0 24 24" width={14} height={14} fill="currentColor"><path d={socialIconPaths[s.platform]}/></svg>;
   return <li key={s.platform} style={{display:'flex'}}>
    {s.url
     ?<a href={s.url} target="_blank" rel="noopener noreferrer me" aria-label={'Landshop on '+s.label} title={s.label} style={circle}>{icon}</a>
     // Shown as an icon until Landshop confirms the profile URL in lib/social-links.ts.
     :<span role="img" aria-label={s.label} title={s.label} style={circle}>{icon}</span>}
   </li>})}
 </ul>;
}
