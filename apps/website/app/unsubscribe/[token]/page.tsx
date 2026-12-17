import type {Metadata} from 'next';
import UnsubscribeForm from './UnsubscribeForm';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Message preferences',robots:{index:false,follow:false}};
export default async function Unsubscribe({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 return <main className="v22-root v22-section"><div className="v22-container" style={{maxWidth:640,padding:'56px 20px 80px'}}>
  <p style={{color:'#2ba47a',fontWeight:700,letterSpacing:'.08em',fontSize:13,margin:0}}>MESSAGE PREFERENCES</p>
  <h1 style={{margin:'8px 0 12px',color:'#073f34'}}>Stop marketing messages</h1>
  <p style={{color:'#43514c'}}>Choose which Landshop marketing messages you no longer want. You will still receive messages about an application or payment you have with us, because they are part of the service.</p>
  <UnsubscribeForm token={token}/>
 </div></main>;
}
