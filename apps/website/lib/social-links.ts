/** Official Landshop social profiles shown in the top strip.
 * Only add a URL that Landshop has confirmed. Platforms without a URL show their icon without a link. */
export type SocialPlatform='facebook'|'instagram'|'x'|'pinterest'|'tiktok'|'linkedin';
export const socialLinks:{platform:SocialPlatform;label:string;url:string|null}[]=[
 {platform:'facebook',label:'Facebook',url:null},
 {platform:'instagram',label:'Instagram',url:null},
 {platform:'x',label:'X',url:null},
 {platform:'pinterest',label:'Pinterest',url:null},
 {platform:'tiktok',label:'TikTok',url:null},
 {platform:'linkedin',label:'LinkedIn',url:'https://www.linkedin.com/company/landshoplimited'}
];
