'use client';
import {useCallback,useEffect,useState} from 'react';
import {customerDb,friendly} from './db';
import {day,type MemberCard} from '../portal-types';
/**
 * Unlimited-depth referral tree. The server returns one page of one branch at a time
 * (landshop_my_referral_children), and refuses any branch outside the customer's own network.
 * Upline is shown read-only. Only names, codes, join dates, status and avatar photos are shared.
 */
type Branch={rows:MemberCard[];hasMore:boolean;loading:boolean;error:string};
const statusText:Record<string,string>={active:'Verified',pending_email:'Email not confirmed',pending_kyc:'KYC pending',suspended:'Suspended',reserved:'Reserved',vacant:'Vacant'};
const photoCache=new Map<string,string>();
async function signPhotos(cards:MemberCard[]){
 const need=cards.map(c=>c.photo_path).filter((p):p is string=>!!p&&p.split('/')[1]==='avatar'&&!photoCache.has(p));
 if(!need.length)return;
 const {data}=await customerDb().storage.from('landshop-customer-files').createSignedUrls(need,3600);
 (data||[]).forEach((d:{path:string|null;signedUrl:string})=>{if(d.path&&d.signedUrl)photoCache.set(d.path,d.signedUrl)});
}
function Face({card,size=44}:{card:{name:string;photo_path?:string|null};size?:number}){
 const src=card.photo_path?photoCache.get(card.photo_path):undefined;
 return src?<img className="rt-face" src={src} alt="" width={size} height={size}/>:<span className="rt-face rt-face-empty" style={{width:size,height:size}} aria-hidden="true">{card.name.slice(0,1).toUpperCase()}</span>;
}
export default function ReferralTree({me}:{me:{code:string;name:string;photo:string|null}}){
 const [upline,setUpline]=useState<MemberCard[]|null>(null),[branches,setBranches]=useState<Record<string,Branch>>({}),[open,setOpen]=useState<Record<string,boolean>>({}),[err,setErr]=useState(''),[,bump]=useState(0);
 const load=useCallback(async(parent:number|null,after:number|null)=>{
  const key=String(parent??'me');
  setBranches(b=>({...b,[key]:{rows:b[key]?.rows||[],hasMore:b[key]?.hasMore||false,loading:true,error:''}}));
  const {data,error}=await customerDb().rpc('landshop_my_referral_children',{p_parent:parent,p_after:after,p_limit:25});
  if(error){setBranches(b=>({...b,[key]:{...b[key],loading:false,error:friendly(error)}}));return}
  const rows=(data?.rows||[]) as MemberCard[];await signPhotos(rows);
  setBranches(b=>({...b,[key]:{rows:[...(after?b[key]?.rows||[]:[]),...rows],hasMore:Boolean(data?.has_more),loading:false,error:''}}));
 },[]);
 useEffect(()=>{(async()=>{
  const {data,error}=await customerDb().rpc('landshop_my_referral_upline',{p_levels:12});
  if(error){setErr(friendly(error));setUpline([]);}else{const rows=(data||[]) as MemberCard[];await signPhotos(rows);setUpline(rows);bump(x=>x+1)}
  load(null,null);
 })()},[load]);
 const toggle=(c:MemberCard)=>{const k=String(c.number);setOpen(o=>({...o,[k]:!o[k]}));if(!branches[k])load(c.number,null)};
 const renderBranch=(key:string,parent:number|null,depth:number):React.ReactNode=>{
  const b=branches[key];if(!b)return null;
  return <ul className="rt-level" role="group">{b.rows.map(c=>{const k=String(c.number);const isOpen=!!open[k];
   return <li key={k} role="treeitem" aria-expanded={c.direct_count?isOpen:undefined}>
    <div className="rt-node"><Face card={c}/><div className="rt-meta"><strong>{c.name}</strong><small>{c.code} · Joined {day(c.joined_at)}</small>
     <span className={'cp-pill cp-'+(c.status==='active'?'ok':c.status==='suspended'?'bad':'warn')}>{statusText[c.status]||c.status}</span></div>
     {c.direct_count>0?<button type="button" className="rt-toggle" aria-label={(isOpen?'Hide ':'Show ')+c.direct_count+' referrals of '+c.name} onClick={()=>toggle(c)}>{c.direct_count} {isOpen?'−':'+'}</button>:<span className="rt-leaf">No referrals yet</span>}</div>
    {isOpen&&renderBranch(k,c.number,depth+1)}</li>})}
   {b.loading&&<li className="rt-status">Loading…</li>}
   {b.error&&<li className="rt-status cp-error" role="alert">{b.error} <button type="button" className="cx-link" onClick={()=>load(parent,null)}>Retry</button></li>}
   {b.hasMore&&!b.loading&&<li className="rt-status"><button type="button" className="cx-link" onClick={()=>load(parent,b.rows[b.rows.length-1]?.number??null)}>Show more</button></li>}
   {!b.loading&&!b.error&&!b.rows.length&&depth===0&&<li className="rt-status cx-muted">Nobody has joined with your code yet. Share it from Referral Network.</li>}
  </ul>;
 };
 return <section className="cx-card rt">
  <div className="cx-card-head"><h3>Referral tree</h3><small className="cx-muted">Tap + to open a branch. You can see your upline and everyone below you.</small></div>
  {err&&<p className="cp-error" role="alert">{err}</p>}
  {upline&&upline.length>0&&<ol className="rt-upline" aria-label="Your upline">{[...upline].reverse().map(c=><li key={c.number}><Face card={c} size={34}/><span><strong>{c.name}</strong><small>{c.code}</small></span></li>)}</ol>}
  <div className="rt-me"><span className="rt-face-wrap">{me.photo?<img className="rt-face" src={me.photo} alt="" width={56} height={56}/>:<span className="rt-face rt-face-empty" style={{width:56,height:56}}>{me.name.slice(0,1).toUpperCase()}</span>}</span>
   <div><strong>{me.name} (you)</strong><small>{me.code||'Code pending'}</small></div></div>
  <div className="rt-tree" role="tree" aria-label="People who joined through you">{renderBranch('me',null,0)}</div>
 </section>;
}
