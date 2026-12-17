'use client';
import {cardImage} from '../lib/responsive-image';
import ApprovedArrow from './ApprovedArrow';

import {useMemo,useState} from 'react';
import Link from 'next/link';
// Category labels share one style: all-caps labels read as Title Case.
const label=(c:string)=>c===c.toUpperCase()?c.charAt(0)+c.slice(1).toLowerCase():c;
type Article={slug:string;title:string;category:string;summary:string;image:string;imageAlt?:string;readingMinutes:number;tags?:string[]};
export default function V22InsightsList({articles,initialCategory='All'}:{articles:Article[];initialCategory?:string}){
 const [category,setCategory]=useState(()=>{const wanted=initialCategory.toLowerCase();return articles.find(a=>a.category.toLowerCase()===wanted)?.category||'All'}),[query,setQuery]=useState('');
 const categories=['All',...new Set(articles.map(a=>a.category))];
 const matches=useMemo(()=>articles.filter(a=>(category==='All'||a.category===category)&&[a.title,a.summary,a.category,...(a.tags||[])].join(' ').toLowerCase().includes(query.trim().toLowerCase())),[articles,category,query]);
 return <section className="v22-root"><div className="v22-container">
  <div className="v22-heading"><div><h1>Insights</h1></div><label className="v22-search-label">Search insights<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search property, mortgage, lifestyle…" maxLength={100}/></label></div>
  <div className="v22-category-tabs" role="group" aria-label="Filter articles by category">{categories.map(c=><button type="button" key={c} aria-pressed={category===c} onClick={()=>setCategory(c)} className={category===c?'active':''}>{label(c)}</button>)}</div>
  <p aria-live="polite" className="v22-count">{matches.length} article{matches.length===1?'':'s'} found</p>
  <div className="v22-insights-grid">{matches.map((a,index)=><article className="v22-insight-card" key={a.slug}><Link href={'/insights/'+a.slug} className="v22-insight-cover"><img src={a.image} {...cardImage(a.image)} alt={a.imageAlt||'Real documentary image illustrating '+a.title} loading={index<3?'eager':'lazy'} fetchPriority={index===0?'high':undefined} decoding="async"/></Link><div className="v22-insight-content"><small>{label(a.category)} · {a.readingMinutes} min read</small><h3><Link href={'/insights/'+a.slug}>{a.title}</Link></h3><p>{a.summary}</p><Link className="v22-text-link" href={'/insights/'+a.slug}>Read article <ApprovedArrow /></Link></div></article>)}</div>
  {!matches.length&&<div className="v22-action-panel"><h3>No matching articles</h3><p>Try a different category or remove the search text.</p><button type="button" className="v22-btn" onClick={()=>{setQuery('');setCategory('All')}}>Clear filters</button></div>}
  </div></section>;
}
