/**
 * Visual Studio data layer. `supabaseBackend` talks to the studio_* tables and functions;
 * `memoryBackend` keeps everything in the browser and is used by the interactive preview and
 * the Playwright tests. Both implement the same interface, so the editor code is identical.
 */
import {createBrowserClient} from '@supabase/ssr';
import type {StudioNode,SeoFields,Placement,StudioDocKind} from '../../../../../packages/shared/studio/schema';

export type DocSummary={id:string;kind:StudioDocKind;title:string;route:string|null;placement:Placement|null;status:'draft'|'published'|'archived';updated_at:string;draft_rev:number};
export type StudioDocument=DocSummary&{draft:StudioNode[]|Record<string,unknown>;seo:SeoFields};
export type Version={id:string;document_id:string;kind:'snapshot'|'published'|'unpublished';title:string;reason:string;publish_at:string;created_at:string;tree:unknown;seo:SeoFields};
export type MediaItem={path:string;url:string;name:string;folder:string;size?:number;created_at?:string;alt:string;caption:string;focal_x:number;focal_y:number;width?:number|null;height?:number|null;deletable:boolean};
export type CollectionItem={id:string;collection:string;title:string;data:Record<string,unknown>;status:'draft'|'published'|'archived';sort:number;publish_at:string};
export type Redirect={id:string;from_path:string;to_path:string;code:number;active:boolean;note:string};
export type Rights={edit:boolean;publish:boolean;email:string;manage?:boolean;scope?:string[]};
export type Grant={user_id:string;email:string;permission:'studio.edit'|'studio.publish';scope:string[];created_at:string};

export interface StudioBackend{
 demo:boolean;
 rights():Promise<Rights>;
 list():Promise<DocSummary[]>;
 get(id:string):Promise<StudioDocument>;
 create(kind:StudioDocKind,title:string,opts?:{route?:string|null;placement?:Placement|null;draft?:unknown;seo?:SeoFields}):Promise<StudioDocument>;
 saveDraft(id:string,expected:number,draft:unknown,meta?:{title?:string;seo?:SeoFields;placement?:Placement|null;route?:string|null}):Promise<{draft_rev:number;updated_at:string}>;
 snapshot(id:string,reason:string):Promise<void>;
 publish(id:string,reason:string,at?:string|null):Promise<Version>;
 unpublish(id:string,reason:string):Promise<void>;
 versions(id:string):Promise<Version[]>;
 restore(versionId:string):Promise<number>;
 rollback(versionId:string,reason:string):Promise<void>;
 cancelSchedule(versionId:string):Promise<void>;
 archive(id:string,reason:string):Promise<void>;
 duplicate(id:string,title:string,route?:string|null):Promise<StudioDocument>;
 media:{list():Promise<MediaItem[]>;upload(file:Blob,name:string,folder:string):Promise<MediaItem>;move(path:string,to:string):Promise<void>;remove(paths:string[]):Promise<number>;saveMeta(item:Pick<MediaItem,'path'|'alt'|'caption'|'focal_x'|'focal_y'|'width'|'height'|'folder'>):Promise<void>};
 collections:{list(collection:string):Promise<CollectionItem[]>;save(item:Partial<CollectionItem>&{collection:string;title:string}):Promise<CollectionItem>;remove(id:string):Promise<void>};
 redirects:{list():Promise<Redirect[]>;save(r:Partial<Redirect>&{from_path:string;to_path:string}):Promise<Redirect>;remove(id:string):Promise<void>};
 /** Returns the live site's HTML for a coded page (used to pick where a section goes). */
 snapshotHTML(route:string):Promise<string>;
 access:{list():Promise<Grant[]>;grant(email:string,permission:Grant['permission'],scope:string[],enabled:boolean):Promise<void>;
  /** For someone with no account yet: creates a staff invitation for website editing and emails it. Returns what happened, in words. */
  invite?(email:string,permission:Grant['permission'],scope:string[]):Promise<string>};
}

const BUCKET='landshop-website-public';
const friendly=(e:unknown)=>{const m=e&&typeof e==='object'&&'message' in e?String((e as {message:string}).message):String(e);
 if(/40001|another window/.test(m))return Error(m.replace(/^.*?This page/,'This page'));
 if(/42501|access required/i.test(m))return Error('Your account cannot do this. Ask an owner for Visual Studio publishing rights.');
 if(/check constraint|violates/.test(m))return Error('Something on this page is not allowed (for example markup or an outside link). Remove it and save again.');
 if(/duplicate key.*route/.test(m))return Error('Another page already uses this address.');
 return Error(m||'Something went wrong. Try again.')};

export function supabaseBackend():StudioBackend{
 const db=createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:{domain:'.landshopnigeria.com',path:'/',sameSite:'lax',secure:true}});
 const one=async<T,>(p:PromiseLike<{data:T|null;error:unknown}>)=>{const {data,error}=await p;if(error)throw friendly(error);return data as T};
 const cols='id,kind,title,route,placement,status,updated_at,draft_rev';
 const metaOf=async()=>{const rows=await one<{path:string;alt:string;caption:string;focal_x:number;focal_y:number;width:number|null;height:number|null;folder:string}[]>(db.from('studio_media').select('*').limit(5000));return new Map(rows.map(r=>[r.path,r]))};
 return {demo:false,
  async rights(){const {data:{user}}=await db.auth.getUser();if(!user)return {edit:false,publish:false,email:''};
   const [e,p,m,g]=await Promise.all([db.rpc('studio_can',{p_user:user.id,p_permission:'studio.edit'}),db.rpc('studio_can',{p_user:user.id,p_permission:'studio.publish'}),db.rpc('landshop_is_management',{p_user:user.id}),db.from('studio_grants').select('scope').eq('user_id',user.id)]);
   const scopes=((g.data||[]) as {scope:string[]}[]);const scope=m.data===true||scopes.some(x=>!x.scope.length)?[]:[...new Set(scopes.flatMap(x=>x.scope))];
   return {edit:e.data===true,publish:p.data===true,email:user.email||'',manage:m.data===true,scope}},
  list:()=>one(db.from('studio_documents').select(cols).neq('status','archived').order('kind').order('sort').order('title')),
  get:id=>one(db.from('studio_documents').select(cols+',draft,seo').eq('id',id).single()),
  async create(kind,title,o={}){return one(db.rpc('studio_create_document',{p_kind:kind,p_title:title,p_route:o.route??null,p_placement:o.placement??null,p_draft:o.draft??null,p_seo:o.seo??{}}).single())},
  async saveDraft(id,expected,draft,m={}){const rows=await one<{draft_rev:number;updated_at:string}[]>(db.rpc('studio_save_draft',{p_id:id,p_expected:expected,p_draft:draft,p_title:m.title??null,p_seo:m.seo??null,p_placement:m.placement??null,p_route:m.route??null}));return rows[0]},
  async snapshot(id,reason){await one(db.rpc('studio_snapshot',{p_id:id,p_reason:reason}))},
  publish:(id,reason,at)=>one(db.rpc('studio_publish',{p_id:id,p_reason:reason,p_publish_at:at||null}).single()),
  async unpublish(id,reason){await one(db.rpc('studio_unpublish',{p_id:id,p_reason:reason}))},
  versions:id=>one(db.from('studio_versions').select('*').eq('document_id',id).order('created_at',{ascending:false}).limit(100)),
  restore:v=>one(db.rpc('studio_restore',{p_version:v})),
  async rollback(v,reason){await one(db.rpc('studio_rollback',{p_version:v,p_reason:reason}))},
  async cancelSchedule(v){await one(db.rpc('studio_cancel_schedule',{p_version:v}))},
  async archive(id,reason){await one(db.rpc('studio_archive',{p_id:id,p_reason:reason}))},
  duplicate:(id,title,route)=>one(db.rpc('studio_duplicate',{p_id:id,p_title:title,p_route:route??null}).single()),
  media:{
   async list(){const meta=await metaOf();const out:MediaItem[]=[];
    const walk=async(prefix:string,depth:number)=>{const {data,error}=await db.storage.from(BUCKET).list(prefix,{limit:1000,sortBy:{column:'created_at',order:'desc'}});if(error)throw friendly(error);
     for(const e of data||[]){const path=(prefix?prefix+'/':'')+e.name;if(!e.id){if(depth<3)await walk(path,depth+1);continue}
      const m=meta.get(path);out.push({path,url:db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,name:e.name,folder:m?.folder??prefix,size:(e.metadata as {size?:number}|null)?.size,created_at:e.created_at,alt:m?.alt||'',caption:m?.caption||'',focal_x:m?.focal_x??50,focal_y:m?.focal_y??50,width:m?.width,height:m?.height,deletable:true})}};
    await walk('',0);return out},
   async upload(file,name,folder){const safe=name.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'image';const path=(folder?folder+'/':'')+Date.now().toString(36)+'-'+safe;
    const {error}=await db.storage.from(BUCKET).upload(path,file,{contentType:file.type||'image/webp',upsert:false,cacheControl:'31536000'});if(error)throw friendly(error);
    return {path,url:db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,name:safe,folder,alt:'',caption:'',focal_x:50,focal_y:50,deletable:true}},
   async move(path,to){const {error}=await db.storage.from(BUCKET).move(path,to);if(error)throw friendly(error);await db.from('studio_media').update({path:to}).eq('path',path)},
   async remove(paths){const {data,error}=await db.storage.from(BUCKET).remove(paths);if(error)throw friendly(error);await db.from('studio_media').delete().in('path',paths);return data?.length||0},
   async saveMeta(m){await one(db.from('studio_media').upsert({...m,folder:m.folder||''}))},
  },
  collections:{
   list:c=>one(db.from('studio_collection_items').select('*').eq('collection',c).neq('status','archived').order('sort').order('title')),
   async save(item){const row={collection:item.collection,title:item.title,data:item.data||{},status:item.status||'draft',sort:item.sort??0,publish_at:item.publish_at||new Date().toISOString()};
    return item.id?one(db.from('studio_collection_items').update(row).eq('id',item.id).select('*').single()):one(db.from('studio_collection_items').insert(row).select('*').single())},
   async remove(id){await one(db.from('studio_collection_items').delete().eq('id',id))},
  },
  redirects:{
   list:()=>one(db.from('studio_redirects').select('*').order('from_path')),
   async save(r){const row={from_path:r.from_path,to_path:r.to_path,code:r.code||301,active:r.active??true,note:r.note||''};return r.id?one(db.from('studio_redirects').update(row).eq('id',r.id).select('*').single()):one(db.from('studio_redirects').insert(row).select('*').single())},
   async remove(id){await one(db.from('studio_redirects').delete().eq('id',id))},
  },
  access:{
   list:()=>one(db.rpc('studio_list_grants')),
   async grant(email,permission,scope,enabled){await one(db.rpc('studio_grant_by_email',{p_email:email,p_permission:permission,p_scope:scope,p_enabled:enabled}))},
   async invite(email,permission,scope){
    const perms=permission==='studio.publish'?['studio.edit','studio.publish']:['studio.edit'];
    const r=await one<{url:string;expires_at:string}>(db.rpc('landshop_admin_invite_staff',{p_email:email,p_full_name:'',p_role:'staff',p_permissions:perms,p_note:'Website editing (Visual Studio)',p_days:7,p_studio_scope:scope}));
    try{const res=await fetch('/api/admin/staff-invite-email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,url:r.url})});
     const d=await res.json().catch(()=>({})) as {sent?:boolean;missing?:string[];error?:string};
     if(d.sent)return 'Invitation emailed to '+email+'. When they accept it, they can edit '+(scope.length?'the pages you picked':'the website')+' here.';
     return 'Invitation created, but the email did not go out'+(d.missing?.length?' (email sending is not set up yet)':d.error?': '+d.error:'')+'. Send them this link: '+r.url}
    catch{return 'Invitation created, but the email did not go out. Send them this link: '+r.url}},
  },
  async snapshotHTML(route){const r=await fetch('/api/admin/content/snapshot?route='+encodeURIComponent(route));const b=await r.json();if(!r.ok||!b.html)throw Error(b.error||'Page unavailable');return b.html},
 };
}

/* ---------------- In-browser backend (preview and tests) ---------------- */
type MemDoc=StudioDocument&{versions:Version[]};
export function memoryBackend(seed:{docs?:Partial<StudioDocument>[];html?:Record<string,string>;storageKey?:string}={}):StudioBackend{
 const key=seed.storageKey;
 const load=():{docs:MemDoc[];media:MediaItem[];collections:CollectionItem[];redirects:Redirect[];grants?:Grant[]}|null=>{if(!key||typeof localStorage==='undefined')return null;try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}};
 const uid=()=>crypto.randomUUID();const now=()=>new Date().toISOString();
 const state:{docs:MemDoc[];media:MediaItem[];collections:CollectionItem[];redirects:Redirect[];grants?:Grant[]}=load()||{docs:(seed.docs||[]).map(d=>({id:d.id||uid(),kind:d.kind||'page',title:d.title||'Page',route:d.route??null,placement:d.placement??null,status:d.status||'draft',updated_at:now(),draft_rev:1,draft:d.draft||[],seo:d.seo||{},versions:[]})) as MemDoc[],media:[],collections:[],redirects:[]};
 const persist=()=>{if(key)try{localStorage.setItem(key,JSON.stringify(state))}catch{}};
 const find=(id:string)=>{const d=state.docs.find(x=>x.id===id);if(!d)throw Error('Document not found');return d};
 const summary=(d:MemDoc):DocSummary=>({id:d.id,kind:d.kind,title:d.title,route:d.route,placement:d.placement,status:d.status,updated_at:d.updated_at,draft_rev:d.draft_rev});
 const strip=(d:MemDoc):StudioDocument=>{const {versions:_v,...rest}=d;void _v;return JSON.parse(JSON.stringify(rest))};
 const delay=<T,>(v:T)=>new Promise<T>(r=>setTimeout(()=>r(v),60));
 const unsafe=(x:unknown)=>/<[a-z!/?]|javascript:|vbscript:/i.test(JSON.stringify(x));
 const addVersion=(d:MemDoc,kind:Version['kind'],reason:string,at?:string|null,tree?:unknown)=>{const v:Version={id:uid(),document_id:d.id,kind,title:d.title,reason,publish_at:at&&at>now()?at:now(),created_at:now(),tree:JSON.parse(JSON.stringify(tree??d.draft)),seo:d.seo};d.versions.unshift(v);return v};
 return {demo:true,
  rights:()=>delay({edit:true,publish:true,email:'preview@landshop',manage:true,scope:[]}),
  access:{
   list:()=>delay(state.grants||[]),
   async grant(email,permission,scope,enabled){if(!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email))throw Error('Enter a valid email.');state.grants=(state.grants||[]).filter(g=>!(g.email===email.toLowerCase()&&g.permission===permission));if(enabled)state.grants.push({user_id:uid(),email:email.toLowerCase(),permission,scope,created_at:now()});persist();await delay(0)},
  },
  list:()=>delay(state.docs.filter(d=>d.status!=='archived').map(summary)),
  get:id=>delay(strip(find(id))),
  async create(kind,title,o={}){if(kind==='page'&&state.docs.some(d=>d.kind==='page'&&d.route===o.route&&d.status!=='archived'))throw Error('Another page already uses this address.');
   const d:MemDoc={id:uid(),kind,title,route:kind==='page'?o.route??null:null,placement:kind==='section'?o.placement??null:null,status:'draft',updated_at:now(),draft_rev:1,draft:(o.draft as StudioNode[])||(kind==='tokens'?{}:[]),seo:o.seo||{},versions:[]};state.docs.push(d);persist();return delay(strip(d))},
  async saveDraft(id,expected,draft,m={}){const d=find(id);if(d.draft_rev!==expected)throw Error('This page was changed in another window (revision '+d.draft_rev+'). Reload to continue.');
   if(unsafe(draft)||unsafe(m.seo))throw Error('Something on this page is not allowed (for example markup or an outside link). Remove it and save again.');
   d.draft=JSON.parse(JSON.stringify(draft));if(m.title)d.title=m.title;if(m.seo)d.seo=m.seo;if(m.placement!==undefined&&d.kind==='section')d.placement=m.placement;if(m.route&&d.kind==='page')d.route=m.route;d.draft_rev++;d.updated_at=now();persist();return delay({draft_rev:d.draft_rev,updated_at:d.updated_at})},
  async snapshot(id,reason){addVersion(find(id),'snapshot',reason||'Saved version');persist();await delay(0)},
  async publish(id,reason,at){const d=find(id);const v=addVersion(d,'published',reason||'Published',at);d.status='published';persist();return delay(v)},
  async unpublish(id,reason){const d=find(id);d.versions.forEach(v=>{if(v.kind==='published'&&v.publish_at>now()){v.kind='snapshot';v.reason+=' (schedule cancelled)'}});addVersion(d,'unpublished',reason||'Unpublished',null,[]);d.status='draft';persist();await delay(0)},
  versions:id=>delay(JSON.parse(JSON.stringify(find(id).versions))),
  async restore(vid){const d=state.docs.find(x=>x.versions.some(v=>v.id===vid))!;const v=d.versions.find(x=>x.id===vid)!;d.draft=JSON.parse(JSON.stringify(v.tree));d.draft_rev++;persist();return delay(d.draft_rev)},
  async rollback(vid,reason){const d=state.docs.find(x=>x.versions.some(v=>v.id===vid))!;const v=d.versions.find(x=>x.id===vid)!;d.versions.forEach(x=>{if(x.kind==='published'&&x.publish_at>now()){x.kind='snapshot';x.reason+=' (schedule cancelled)'}});addVersion(d,'published',reason||'Rolled back',null,v.tree);d.status='published';persist();await delay(0)},
  async cancelSchedule(vid){for(const d of state.docs)for(const v of d.versions)if(v.id===vid&&v.kind==='published'){v.kind='snapshot';v.reason+=' (schedule cancelled)'}persist();await delay(0)},
  async archive(id){const d=find(id);d.status='archived';persist();await delay(0)},
  async duplicate(id,title,route){const s=find(id);return this.create(s.kind,title,{route:route??null,placement:s.placement,draft:JSON.parse(JSON.stringify(s.draft)),seo:s.seo})},
  media:{
   list:()=>delay([...state.media]),
   async upload(file,name,folder){const url=await new Promise<string>(r=>{const fr=new FileReader();fr.onload=()=>r(String(fr.result));fr.readAsDataURL(file)});
    // Data URLs never reach the database: the preview only shows them on screen.
    const item:MediaItem={path:(folder?folder+'/':'')+Date.now().toString(36)+'-'+name,url,name,folder,alt:'',caption:'',focal_x:50,focal_y:50,deletable:true,created_at:now()};state.media.unshift(item);return delay(item)},
   async move(path,to){const m=state.media.find(x=>x.path===path);if(m){m.path=to;m.name=to.split('/').pop()!;m.folder=to.split('/').slice(0,-1).join('/')}await delay(0)},
   async remove(paths){const n=state.media.length;state.media=state.media.filter(m=>!paths.includes(m.path));return delay(n-state.media.length)},
   async saveMeta(meta){const m=state.media.find(x=>x.path===meta.path);if(m)Object.assign(m,meta);await delay(0)},
  },
  collections:{
   list:c=>delay(state.collections.filter(x=>x.collection===c&&x.status!=='archived').sort((a,b)=>a.sort-b.sort)),
   async save(item){let row=item.id?state.collections.find(x=>x.id===item.id):undefined;if(row)Object.assign(row,item);else{row={id:uid(),data:{},status:'draft',sort:0,publish_at:now(),...item} as CollectionItem;state.collections.push(row)}persist();return delay({...row})},
   async remove(id){state.collections=state.collections.filter(x=>x.id!==id);persist();await delay(0)},
  },
  redirects:{
   list:()=>delay([...state.redirects]),
   async save(r){if(!/^\/[A-Za-z0-9._~/-]*$/.test(r.from_path))throw Error('The old address must start with / and use only letters, numbers and dashes.');let row=r.id?state.redirects.find(x=>x.id===r.id):undefined;if(row)Object.assign(row,r);else{row={id:uid(),code:301,active:true,note:'',...r} as Redirect;state.redirects.push(row)}persist();return delay({...row})},
   async remove(id){state.redirects=state.redirects.filter(x=>x.id!==id);persist();await delay(0)},
  },
  async snapshotHTML(route){const h=seed.html?.[route];if(!h)throw Error('This page is not in the preview.');return h},
 };
}
