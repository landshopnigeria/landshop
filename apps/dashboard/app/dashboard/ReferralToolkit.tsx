'use client';
import {useMemo,useState} from 'react';
import qrcode from 'qrcode-generator';

/**
 * My Referral Dashboard, owner round 5 (16 Dec 2026), rebuilt to the owner's mockup.
 * Order: overview, personal link + QR, performance, recent activity, reward history, information and privacy.
 * The QR code is drawn in the browser from the member's own referral link, so it always renders as a real image.
 * Counts come from landshop_referral_summary, milestones from landshop_referral_activity (no names or emails),
 * rewards from referral_reward_events. A reward shows as Paid only when finance has recorded it as paid and approved.
 */
type ReferralSummary={total_referrals:number;email_verified:number;kyc_verified:number;approved_applications:number};
type ReferralActivity={joined_at:string;milestone:string;email_verified:boolean;kyc_approved:boolean;application_approved:boolean};
type RewardEvent={id:string;created_at:string;description:string|null;status:string;direction:string;amount_kobo:number;source_transaction_id?:string|null;approved_at?:string|null};

const PORTAL_SIGNUP='https://portal.landshopnigeria.com/?mode=signup&ref=';
const naira=(kobo:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(kobo/100);
const day=(iso:string)=>new Date(iso).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'});
const cap=(s:string)=>s?s.charAt(0).toUpperCase()+s.slice(1).replaceAll('_',' '):'';

/** Paid only when the finance record says paid AND carries an approval time. Anything else shows its own status. */
export function rewardStatus(r:RewardEvent):{label:string;tone:'paid'|'pending'|'neutral'|'void'}{
 const s=(r.status||'').toLowerCase();
 if(['paid','settled','completed'].includes(s))return r.approved_at?{label:'Paid',tone:'paid'}:{label:'Awaiting confirmation',tone:'pending'};
 if(['pending','processing','queued','awaiting_approval'].includes(s))return {label:'Pending',tone:'pending'};
 if(s==='approved')return {label:'Approved',tone:'neutral'};
 if(['reversed','cancelled','canceled','rejected','void','failed'].includes(s))return {label:cap(s),tone:'void'};
 return {label:cap(s)||'Recorded',tone:'neutral'};
}

function Svg({d,size=22}:{d:string;size?:number}){return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>}
const ICON={
 link:'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2',
 copy:'M9 9h10v11H9zM5 15V4h10',
 download:'M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14',
 users:'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 4 6',
 mail:'M3 6h18v12H3zM3 7l9 6 9-6',
 shield:'M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6zM8.5 12l2.5 2.5 4.5-5',
 award:'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM8.5 14 7 21l5-3 5 3-1.5-7M12 6.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z',
 coins:'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3ZM4 5v5c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 10v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5M4 15v4c0 1.7 3.6 3 8 3s8-1.3 8-3v-4',
 info:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 11v6M12 7.5v.5',
 check:'M5 12.5 10 17 19 7',
 share:'M15 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM15 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.6 13.5l3.8 2.2M12.4 6.3 8.6 8.5'
};

/** Builds the QR matrix for the referral link. Returns the SVG markup as a data URL plus the matrix for PNG export. */
function useQr(text:string){
 return useMemo(()=>{
  if(!text)return null;
  const qr=qrcode(0,'M');qr.addData(text);qr.make();
  const n=qr.getModuleCount(),m=4,size=n+m*2;let path='';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))path+='M'+(c+m)+' '+(r+m)+'h1v1h-1z';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges"><rect width="'+size+'" height="'+size+'" fill="#fff"/><path d="'+path+'" fill="#0b2a22"/></svg>';
  return {src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),n,dark:(r:number,c:number)=>qr.isDark(r,c)};
 },[text]);
}

export default function ReferralToolkit({code,summary,activity=[],rewards=[],compact=false}:{code:string|null;summary:ReferralSummary|null;activity?:ReferralActivity[];rewards?:RewardEvent[];compact?:boolean}){
 const [feedback,setFeedback]=useState('');
 const invitation=code?PORTAL_SIGNUP+encodeURIComponent(code):'';
 const qr=useQr(invitation);
 const counts=[
  {label:'Registrations',value:Number(summary?.total_referrals||0),icon:ICON.users},
  {label:'Email Verified',value:Number(summary?.email_verified||0),icon:ICON.mail},
  {label:'KYC Approved',value:Number(summary?.kyc_verified||0),icon:ICON.shield},
  {label:'Approved Applications',value:Number(summary?.approved_applications||0),icon:ICON.award}
 ];
 const say=(text:string)=>{setFeedback(text);window.setTimeout(()=>setFeedback(f=>f===text?'':f),3200)};
 const copy=async(s:string,what:string)=>{try{await navigator.clipboard.writeText(s);say(what+' copied')}catch{say('Select the link and copy it with your browser.')}};
 const share=async()=>{
  if(!invitation)return;
  if(typeof navigator.share==='function'){try{await navigator.share({title:'Join Landshop Nigeria',text:'Explore property opportunities with Landshop.',url:invitation});return}catch{}}
  await copy(invitation,'Referral link');
 };
 const social=(channel:string)=>{
  if(!invitation)return;
  const text='Discover Landshop Nigeria through my invitation: '+invitation;
  const encoded=encodeURIComponent(text),link=encodeURIComponent(invitation);
  const urls:Record<string,string>={
   WhatsApp:'https://wa.me/?text='+encoded,
   Facebook:'https://www.facebook.com/sharer/sharer.php?u='+link,
   X:'https://twitter.com/intent/tweet?text='+encoded,
   LinkedIn:'https://www.linkedin.com/sharing/share-offsite/?url='+link,
   Telegram:'https://t.me/share/url?url='+link+'&text='+encodeURIComponent('Join me on Landshop Nigeria')
  };
  const url=urls[channel];if(url)window.open(url,'_blank','noopener,noreferrer');
 };
 const downloadQr=()=>{
  if(!qr||!code)return;
  const scale=12,m=4,size=(qr.n+m*2)*scale,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.fillStyle='#0b2a22';
  for(let r=0;r<qr.n;r++)for(let c=0;c<qr.n;c++)if(qr.dark(r,c))ctx.fillRect((c+m)*scale,(r+m)*scale,scale,scale);
  const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='Landshop-'+code+'-Referral-QR.png';document.body.appendChild(a);a.click();a.remove();
  say('QR code downloaded');
 };

 return <section className="rf" id="referrals" aria-labelledby="rf-title">
  <header className="rf-head">
   <h2 id="rf-title" className="rf-bar">My Referral Dashboard</h2>
   <p>Invite people to Landshop and earn rewards when eligible applications are approved.</p>
  </header>

  {!code?<div className="rf-card rf-empty"><span className="rf-empty-icon"><Svg d={ICON.link} size={30}/></span><h3>Your referral link is being prepared</h3><p>Refresh this page after your account registration is complete.</p></div>:
  <div className="rf-card rf-share">
   <div className="rf-link">
    <div className="rf-title-row"><span className="rf-icon"><Svg d={ICON.link}/></span><h3>Your Personal Referral Link</h3></div>
    <div className="rf-url-row">
     <input className="rf-url" readOnly value={invitation} aria-label="Your personal referral link" onFocus={e=>e.currentTarget.select()}/>
     <button type="button" className="rf-btn rf-btn-green" onClick={()=>copy(invitation,'Referral link')}><Svg d={ICON.copy} size={17}/>Copy</button>
    </div>
    <p className="rf-help">Share this link with anyone to invite them to register on Landshop.</p>
    <div className="rf-code">Referral code <strong>{code}</strong><button type="button" className="rf-mini" onClick={()=>copy(code,'Referral code')} aria-label="Copy referral code"><Svg d={ICON.copy} size={14}/></button></div>
    <div className="rf-socials" aria-label="Share your link">
     <button type="button" className="rf-chip rf-chip-main" onClick={share}><Svg d={ICON.share} size={15}/>Share</button>
     {['WhatsApp','Facebook','X','LinkedIn','Telegram'].map(c=><button key={c} type="button" className="rf-chip" onClick={()=>social(c)}>{c}</button>)}
    </div>
   </div>
   <div className="rf-qr">
    <div className="rf-qr-frame">{qr&&<img src={qr.src} width={150} height={150} alt="QR code that opens your personal Landshop sign-up link"/>}</div>
    <div className="rf-qr-text">
     <h3>Your Referral QR Code</h3>
     <p>Scan this QR code with a phone camera to open your personal sign-up link and register.</p>
     <button type="button" className="rf-btn rf-btn-orange" onClick={downloadQr}><Svg d={ICON.download} size={17}/>Download QR Code</button>
    </div>
   </div>
   <p className="rf-feedback" role="status" aria-live="polite">{feedback}</p>
  </div>}

  {!compact&&<>
  <h3 className="rf-bar rf-sub">Referral Performance</h3>
  <div className="rf-stats">
   {counts.map(c=><article key={c.label} className="rf-card rf-stat"><span className="rf-icon rf-icon-lg"><Svg d={c.icon} size={26}/></span><div><strong>{c.value.toLocaleString('en-NG')}</strong><span>{c.label}</span></div></article>)}
  </div>

  <h3 className="rf-bar rf-sub">Recent Referral Activity</h3>
  {activity.length?<ol className="rf-card rf-activity">{activity.map((item,index)=><li key={item.joined_at+'-'+index}>
    <span className="rf-dot"><Svg d={ICON.check} size={14}/></span>
    <div><strong>{item.milestone}</strong><small>A person you invited · {[item.email_verified&&'email verified',item.kyc_approved&&'KYC approved',item.application_approved&&'application approved'].filter(Boolean).join(', ')||'registered'}</small></div>
    <time dateTime={item.joined_at}>{day(item.joined_at)}</time>
   </li>)}</ol>
  :<div className="rf-card rf-empty"><span className="rf-empty-icon"><Svg d={ICON.users} size={34}/></span><h4>No referrals yet</h4><p>Share your personal link or QR code to invite new customers.</p></div>}

  <h3 className="rf-bar rf-sub">Referral Reward History</h3>
  {rewards.length?<div className="rf-card rf-table-wrap"><table className="rf-table">
   <thead><tr><th scope="col">Reward description</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Credit</th><th scope="col">Reference</th><th scope="col">Date</th></tr></thead>
   <tbody>{rewards.map(r=>{const st=rewardStatus(r);return <tr key={r.id}>
    <td data-label="Reward"><span className="rf-reward"><span className="rf-coin"><Svg d={ICON.coins} size={20}/></span><strong>{r.description||'Referral reward'}</strong></span></td>
    <td data-label="Amount" className="rf-amount">{naira(r.amount_kobo)}</td>
    <td data-label="Status"><span className={'rf-pill rf-'+st.tone}>{st.tone==='paid'&&<Svg d={ICON.check} size={14}/>}{st.label}</span></td>
    <td data-label="Credit">{cap(r.direction)||'Credit'}</td>
    <td data-label="Reference" className="rf-ref">{r.source_transaction_id||'Not yet issued'}</td>
    <td data-label="Date">{day(r.approved_at||r.created_at)}</td>
   </tr>})}</tbody>
  </table></div>
  :<div className="rf-card rf-empty rf-empty-sm"><span className="rf-empty-icon"><Svg d={ICON.coins} size={30}/></span><h4>No rewards yet</h4><p>Rewards appear here once Landshop's finance team records them.</p></div>}
  </>}

  <aside className="rf-note" aria-label="Referral information and privacy"><span><Svg d={ICON.info} size={30}/></span>
   <p>Referral rewards are subject to Landshop's verified eligibility rules and authorized financial approval. Personal details and identity documents of referred individuals remain private.</p>
  </aside>
 </section>;
}
