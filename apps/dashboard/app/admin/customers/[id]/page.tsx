import {notFound} from 'next/navigation';
import {requireLandshopStaff} from '../../../../lib/admin-access';
import type {CustomerRecord} from '../../../../lib/customer-record';
import CustomerRecordView from './CustomerRecordView';
import Customer360 from './Customer360';
import '../../platform/platform.css';
export const dynamic='force-dynamic';
export const metadata={title:'Customer record | Landshop admin'};
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id))notFound();
 const {db}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 const [{data,error},c360]=await Promise.all([db.rpc('landshop_admin_customer_record',{p_customer:id}),db.rpc('landshop_admin_customer_360',{p_customer:id})]);
 if(error)return <main className="la-page"><p className="la-alert" role="alert">This customer record could not be loaded{/function|schema cache|PGRST202/.test(error.message)?': the customer record needs its database update, which has not been added yet.':'. Your account may need management access.'}</p></main>;
 const r=data as CustomerRecord|null;
 if(!r||(!r.account&&!r.profile))notFound();
 // Customer 360 (platform update) sits above the full submitted-record view; it is skipped if the update is not live.
 return <>{!c360.error&&c360.data?<Customer360 id={id} c={c360.data}/>:null}<CustomerRecordView id={id} r={r}/></>;
}
