'use client';
// Small shared pieces for the Automation Centre client screens.
import {useCallback, useState} from 'react';
import {useRouter} from 'next/navigation';
import {adminBrowserClient} from '../../../lib/admin-browser';

export const PRODUCTS:[string,string][]=[['develop','Develop'],['incubate','Incubate'],['grow','Grow'],['mortgage','Mortgage'],['property','Property / project'],['general','General']];
export const productLabel=(k?:string|null)=>PRODUCTS.find(p=>p[0]===k)?.[1]||(k?k:'All products');
export const when=(v?:string|null)=>v?new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}).format(new Date(v)):'';
export const pct=(n:number,d:number)=>d>0?`${Math.round(n/d*1000)/10}%`:'–';

let client:ReturnType<typeof adminBrowserClient>|null=null;
export function db(){return client||(client=adminBrowserClient())}

/** Run a database action, show a toast, then refresh server data. */
export function useAction(){
 const router=useRouter();
 const [toast,setToast]=useState<{text:string;error?:boolean}|null>(null);
 const [busy,setBusy]=useState(false);
 const run=useCallback(async<T,>(fn:()=>PromiseLike<{data:T|null;error:any}>,ok:string,{refresh=true}:{refresh?:boolean}={})=>{
  setBusy(true);
  try{
   const {data,error}=await fn();
   if(error){setToast({text:friendly(error),error:true});return null}
   setToast({text:ok});if(refresh)router.refresh();return data;
  }catch(e:any){setToast({text:friendly(e),error:true});return null}
  finally{setBusy(false);setTimeout(()=>setToast(null),4500)}
 },[router]);
 const node=toast?<div className={`ac-toast${toast.error?' error':''}`} role={toast.error?'alert':'status'}>{toast.text}</div>:null;
 return {run,busy,toast:node,say:(text:string,error=false)=>{setToast({text,error});setTimeout(()=>setToast(null),4500)}};
}
export function friendly(e:any){
 const m=String(e?.message||e||'Something went wrong');
 if(/42501|Management access/i.test(m+String(e?.code||'')))return 'Your account cannot make this change.';
 if(/does not exist|Could not find|PGRST20/.test(m))return 'The database update for this feature is not applied yet.';
 return m.replace(/^.*?ERROR:\s*/,'').slice(0,240);
}
export function Pill({value,label}:{value:string;label?:string}){return <span className={`ac-pill ${value}`}>{label||value.replace(/_/g,' ')}</span>}
export function Empty({title,children}:{title:string;children?:React.ReactNode}){return <div className="ac-empty"><strong>{title}</strong>{children}</div>}
