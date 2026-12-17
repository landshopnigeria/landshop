import {notFound} from 'next/navigation';
import {requireLandshopStaff} from '../../../../lib/admin-access';
import type {CustomerRecord} from '../../../../lib/customer-record';
import CustomerRecordView from './CustomerRecordView';
export const dynamic='force-dynamic';
export const metadata={title:'Customer record | Landshop admin'};
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id))notFound();
 const {db}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 const {data,error}=await db.rpc('landshop_admin_customer_record',{p_customer:id});
 if(error)return <main className="la-page"><p className="la-alert" role="alert">This customer record could not be loaded{/function|schema cache|PGRST202/.test(error.message)?': the customer record needs its database update, which has not been added yet.':'. Your account may need management access.'}</p></main>;
 const r=data as CustomerRecord|null;
 if(!r||(!r.account&&!r.profile))notFound();
 return <CustomerRecordView id={id} r={r}/>;
}
