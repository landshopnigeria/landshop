'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {adminBrowserClient} from '../../../lib/admin-browser';
/** Runs one admin RPC with busy/error/success state, then refreshes the server page. Permission checks happen in the database. */
export function useRpc(){
 const router=useRouter();
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function run<T=unknown>(key:string,fn:string,args:Record<string,unknown>,success:string,refresh=true):Promise<T|null>{
  setBusy(key);setError('');setNotice('');
  const {data,error:e}=await adminBrowserClient().rpc(fn,args);
  setBusy('');
  if(e){const m=e.message||'';setError(/Permission required: ([a-z_.]+)/.test(m)?'Your account does not have the “'+m.match(/Permission required: ([a-z_.]+)/)![1]+'” permission. Ask an owner to grant it under Permissions.':/function .* does not exist|schema cache|PGRST202/.test(m)?'This action needs the platform database update, which has not been applied yet.':m);return null}
  setNotice(success);if(refresh)router.refresh();return data as T;
 }
 return {busy,error,notice,run,setError,setNotice};
}
