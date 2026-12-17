import {createRoot} from 'react-dom/client';
import Studio from '/home/user/landshop/apps/dashboard/app/admin/studio/Studio';
import {memoryBackend} from '/home/user/landshop/apps/dashboard/app/admin/studio/backend';
import {builtInTemplates} from '/home/user/landshop/apps/dashboard/app/admin/studio/templates';
declare const __HOME__:string,__ABOUT__:string;
const reset=new URLSearchParams(location.search).has('reset');if(reset)localStorage.removeItem('vs-preview');
const backend=memoryBackend({storageKey:'vs-preview',html:{'/':__HOME__,'/about':__ABOUT__},docs:[
 {id:'00000000-0000-4000-8000-000000000001',kind:'page',title:'December offer',route:'/offers/december',draft:builtInTemplates.find(t=>t.id==='landing')!.build(),seo:{title:'December offer | Landshop',description:'Own a home in Famous Gardens with a flexible plan.'}},
]});
createRoot(document.getElementById('app')!).render(<Studio backend={backend} restyle={<div style={{padding:24}}>The coded-page editor (existing Website editor) opens here in the admin.</div>}/>);
