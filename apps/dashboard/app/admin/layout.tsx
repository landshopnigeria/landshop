import {requireLandshopStaff} from '../../lib/admin-access';
import type {Metadata} from 'next';
export const metadata:Metadata={title:{default:'Admin | Landshop',template:'%s'},robots:{index:false,follow:false,noarchive:true,nosnippet:true}};
import CommandWorkspace from './CommandWorkspace';
import './modern-command.css';
import './admin-theme-2026.css';
import './admin-speed.css';
import './admin-mobile-2026.css';
export default async function Layout({children}:{children:React.ReactNode}){
 const {db,user,delegated}=await requireLandshopStaff(['owner','ceo','founder','admin','technology_officer','technology_consultant']);
 // Invited staff see only the sections their permissions open; management sees everything.
 let allowed:string[]|null=null;
 if(delegated){const {data}=await db.rpc('landshop_my_admin_routes');allowed=((data||[]) as {prefix:string}[]).map(r=>r.prefix)}
 return <CommandWorkspace email={user.email||'Management account'} allowed={allowed}>{children}</CommandWorkspace>;
}
