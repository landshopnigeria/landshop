// Owner request (17 Dec 2026): admin icons must be the same standard line icons the
// main website uses (apps/website/components/SiteIcon.tsx), not unicode symbols.
import type {SVGProps} from 'react';
import SiteIcon,{type SiteIconName} from '../../../website/components/SiteIcon';
const extra={
 inbox:'M22 12h-6l-2 3h-4l-2-3H2 M5.5 5h13l3.5 7v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7z',
 user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
 refresh:'M21 12a9 9 0 0 1-15.5 6.2 M3 12A9 9 0 0 1 18.5 5.8 M18 2v4h-4 M6 22v-4h4',
 send:'M22 2 11 13 M22 2l-7 20-4-9-9-4z',
 image:'M3 3h18v18H3z M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M21 15l-5-5L5 21',
 message:'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
 upload:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12',
 flow:'M6 3v12 M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 9a9 9 0 0 1-9 9',
 survey:'M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
 bell:'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9 M10.3 21a1.9 1.9 0 0 0 3.4 0',
 dot:'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
 folder:'M3 6a1 1 0 0 1 1-1h6l2 2h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
 download:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
 studio:'M3 4h18v16H3z M3 9h18 M9 20V9 M13 13h5 M13 16h3'
} as const;
export type AdminIconName=SiteIconName|keyof typeof extra;
export default function AdminIcon({name,size=19,className='',...props}:{name:AdminIconName,size?:number,className?:string}&Omit<SVGProps<SVGSVGElement>,'name'>){
 if(name in extra){
  return <svg aria-hidden="true" focusable="false" className={'ls-icon '+className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" {...props}><path d={extra[name as keyof typeof extra]}/></svg>;
 }
 return <SiteIcon name={name as SiteIconName} size={size} className={className} {...props}/>;
}
