'use client';
import {useState} from 'react';
import {naira,day,type Investment,type Assumption} from '../portal-types';
/**
 * Projections only from an approved, published assumption set for the investment's category.
 * No assumption set means no projection: Landshop never shows invented returns.
 * Values are labelled as estimates and kept apart from actual payments.
 */
const HORIZONS=[[0.5,'6 months'],[1,'1 year'],[3,'3 years'],[5,'5 years'],[10,'10 years']] as const;
export default function Projections({investment,assumptions}:{investment:Investment;assumptions:Assumption[]}){
 const set=assumptions.find(a=>a.category===investment.category&&a.approved_at);
 const [h,setH]=useState(1);
 if(!set)return <div className="cp-projection cp-projection-off"><h4>Projections</h4><p className="cx-muted">Landshop has not published approved projection assumptions for {investment.category} investments yet, so no estimate is shown. Your actual figures above are always accurate.</p></div>;
 const g=Number(set.annual_appreciation_pct||0)/100,y=Number(set.annual_income_yield_pct||0)/100,base=Number(investment.principal_kobo);
 const rows=HORIZONS.map(([yrs,label])=>({yrs,label,value:Math.round(base*Math.pow(1+g,yrs)),income:Math.round(base*y*yrs)}));
 const sel=rows.find(r=>r.yrs===h)||rows[1];
 return <div className="cp-projection">
  <div className="cx-card-head"><h4>Projected value <span className="cp-tag-estimate">Estimate</span></h4>
   <div className="cx-range" role="group" aria-label="Projection horizon">{rows.map(r=><button key={r.label} type="button" className={r.yrs===h?'on':''} aria-pressed={r.yrs===h} onClick={()=>setH(r.yrs)}>{r.label.replace(' months','M').replace(' years','Y').replace(' year','Y')}</button>)}</div></div>
  <div className="cp-proj-figures">
   <div><small>Actual amount committed</small><strong>{naira(base)}</strong></div>
   <div><small>Estimated value in {sel.label}</small><strong>{naira(sel.value)}</strong></div>
   {y>0&&<div><small>Estimated income over {sel.label}</small><strong>{naira(sel.income)}</strong></div>}
  </div>
  <p className="cp-disclaimer">Estimate based on “{set.name}” ({g*100}% yearly appreciation{y>0?', '+y*100+'% yearly income':''}), approved {day(set.approved_at)}. Source: {set.source}. {set.risk_disclosure} Projections are not guaranteed. Only your signed contract sets binding terms{investment.documented_guarantee?'; see the documented benefit above':''}.</p>
 </div>;
}
