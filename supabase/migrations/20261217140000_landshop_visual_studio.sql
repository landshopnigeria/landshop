-- Landshop Visual Studio (owner master prompt, 17 Dec 2026).
-- Additive only: new studio_* tables, functions and policies, plus wider (longhand) properties for the
-- existing coded-page editor. Nothing existing is dropped or rewritten.
--
-- Model
--  * studio_documents: pages, sections placed on coded pages, global components, templates and the design
--    token set. Each holds a draft (autosaved, optimistic revision check) and a status.
--  * studio_versions: immutable snapshots. A version of kind 'published' with publish_at <= now() is live;
--    a future publish_at is a scheduled publish (no cron needed: the public function reads the clock).
--  * Only block types and style properties from the whitelist are accepted; text that looks like HTML or a
--    script URL is refused. The website validates and renders again with fixed React components.
--  * Rights: studio.edit (drafts) and studio.publish (publish, schedule, rollback). Management accounts
--    (landshop_is_management) have both. Grants live in studio_grants until the shared permission
--    catalogue exists; studio_can() is the only place that reads them.

create table if not exists public.studio_grants(
 user_id uuid not null references auth.users(id) on delete cascade,
 permission text not null check(permission in ('studio.edit','studio.publish')),
 granted_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 primary key(user_id,permission)
);
alter table public.studio_grants enable row level security;

create or replace function public.studio_can(p_user uuid,p_permission text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_user is not null and (
  public.landshop_is_management(p_user)
  or exists(select 1 from public.studio_grants g where g.user_id=p_user and (g.permission=p_permission or (p_permission='studio.edit' and g.permission='studio.publish')))
 )
$$;
revoke all on function public.studio_can(uuid,text) from public,anon;
grant execute on function public.studio_can(uuid,text) to authenticated;

-- Scoped access (owner 17 Dec 07:20): a grant can cover everything (empty scope) or only some areas.
-- Scope items: a page address prefix such as '/offers' (pages there and sections placed there),
-- 'globals' (global components), 'design' (design system), 'media', 'content' (testimonials, FAQs) and 'redirects'.
alter table public.studio_grants add column if not exists scope text[] not null default '{}';
create or replace function public.studio_valid_scope(p text[]) returns boolean language sql immutable set search_path='' as $$
 select coalesce(array_length(p,1),0)<=40 and not exists(select 1 from unnest(p) e where e !~ '^(/[a-z0-9/-]{0,120}|globals|design|media|content|redirects)$')
$$;
alter table public.studio_grants add constraint studio_grants_scope_valid check(public.studio_valid_scope(scope));
create or replace function public.studio_scope_allows(p_user uuid,p_area text,p_route text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_user is not null and (
  public.landshop_is_management(p_user)
  or exists(select 1 from public.studio_grants g where g.user_id=p_user and (
   g.scope='{}' or p_area=any(g.scope)
   or (p_route is not null and exists(select 1 from unnest(g.scope) e where left(e,1)='/' and (e='/' or p_route=e or p_route like e||'/%')))))
 )
$$;
revoke all on function public.studio_scope_allows(uuid,text,text) from public,anon;
grant execute on function public.studio_scope_allows(uuid,text,text) to authenticated;

create policy studio_grants_read on public.studio_grants for select to authenticated using(user_id=(select auth.uid()) or (select public.landshop_is_management(auth.uid())));
grant select on public.studio_grants to authenticated;

-- ---------- Validation ----------
create or replace function public.studio_valid_style_value(p_prop text,p_value text) returns boolean
language plpgsql immutable set search_path='' as $$
declare v text:=btrim(p_value);
begin
 if p_prop not in ('display','flex-direction','flex-wrap','align-items','align-content','justify-content','justify-items','align-self','justify-self','gap','row-gap','column-gap','grid-template-columns','grid-template-rows','grid-column','grid-row','grid-auto-flow','flex','flex-grow','flex-shrink','flex-basis','order','width','height','min-width','max-width','min-height','max-height','aspect-ratio','overflow','overflow-x','overflow-y','object-fit','object-position','box-sizing','margin-top','margin-right','margin-bottom','margin-left','padding-top','padding-right','padding-bottom','padding-left','font-family','font-size','font-weight','font-style','line-height','letter-spacing','word-spacing','text-align','text-transform','text-decoration-line','text-decoration-style','text-decoration-color','text-shadow','color','white-space','word-break','text-wrap','-ls-text-gradient','background-color','background-image','background-size','background-position','background-repeat','background-attachment','background-blend-mode','background-clip','border-top-width','border-top-style','border-top-color','border-right-width','border-right-style','border-right-color','border-bottom-width','border-bottom-style','border-bottom-color','border-left-width','border-left-style','border-left-color','border-top-left-radius','border-top-right-radius','border-bottom-right-radius','border-bottom-left-radius','box-shadow','opacity','filter','backdrop-filter','mix-blend-mode','cursor','transform','transform-origin','rotate','scale','translate','visibility','pointer-events','transition','position','top','right','bottom','left','z-index','inset') then return false;end if;
 if v='' or length(v)>(case when p_prop in ('background-image','-ls-text-gradient') then 900 when p_prop in ('box-shadow','text-shadow','transition','grid-template-columns') then 400 else 160 end) then return false;end if;
 v:=regexp_replace(v,'var\(--ls-[a-z0-9-]{1,40}\)','v','g');
 if p_prop='background-image' then
  v:=regexp_replace(v,'url\((["'']?)(https://(www\.)?landshopnigeria\.com/|https://iwkfagzkogzidrbbezds\.supabase\.co/storage/v1/object/public/landshop-website-public/|/)[A-Za-z0-9._~/%-]{1,240}\1\)','u','g');
 end if;
 if v !~ '^[-#a-zA-Z0-9.%, ()/''"_+]*$' or v ~* '(url\(|expression|javascript|vbscript|image-set|element\(|attr\(|env\(|@|\\|<|>|;|\{|\})' then return false;end if;
 if p_prop='position' then return v in ('static','relative','absolute','sticky','fixed');end if;
 if p_prop='display' then return v in ('block','inline','inline-block','flex','inline-flex','grid','inline-grid','none','contents');end if;
 if p_prop='z-index' then return v ~ '^(-?[0-9]{1,4}|auto)$';end if;
 return true;
end $$;

create or replace function public.studio_valid_style(p_style jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare bp record;st record;pr record;
begin
 if p_style is null then return true;end if;
 if jsonb_typeof(p_style)<>'object' then return false;end if;
 for bp in select * from jsonb_each(p_style) loop
  if bp.key not in ('desktop','laptop','tablet','mobile') or jsonb_typeof(bp.value)<>'object' then return false;end if;
  for st in select * from jsonb_each(bp.value) loop
   if st.key not in ('default','hover','focus','active','disabled') or jsonb_typeof(st.value)<>'object' then return false;end if;
   for pr in select * from jsonb_each(st.value) loop
    if jsonb_typeof(pr.value)<>'string' or not public.studio_valid_style_value(pr.key,pr.value#>>'{}') then return false;end if;
   end loop;
  end loop;
 end loop;
 return true;
end $$;

create or replace function public.studio_valid_nodes(p_nodes jsonb,p_depth int default 0) returns boolean
language plpgsql immutable set search_path='' as $$
declare n jsonb;
begin
 if p_depth>14 or jsonb_typeof(p_nodes)<>'array' or jsonb_array_length(p_nodes)>400 then return false;end if;
 for n in select * from jsonb_array_elements(p_nodes) loop
  if jsonb_typeof(n)<>'object' or coalesce(n->>'id','') !~ '^[a-z0-9]{4,24}$' then return false;end if;
  if coalesce(n->>'type','') not in ('section','container','columns','column','heading','paragraph','richtext','image','video','button','icon','divider','spacer','list','badge',
    'gallery','slider','testimonials','propertyCards','projectCards','team','stats','pricing','cta','accordion','tabs','popup','map','social','formLauncher','contactBlock',
    'roadmap','propertySearch','investment','mortgageCalculator','referral','realtors') then return false;end if;
  if n ? 'props' and jsonb_typeof(n->'props')<>'object' then return false;end if;
  if n ? 'style' and not public.studio_valid_style(n->'style') then return false;end if;
  if n ? 'children' and not public.studio_valid_nodes(n->'children',p_depth+1) then return false;end if;
 end loop;
 return true;
end $$;

-- Anything that could become markup or a script URL is refused, wherever it sits.
create or replace function public.studio_safe_text(p_doc jsonb) returns boolean
language sql immutable set search_path='' as $$
 select octet_length(p_doc::text)<=400000 and p_doc::text !~* '(<[a-z!/?]|javascript:|vbscript:|data:text|expression\()'
$$;

create or replace function public.studio_valid_document(p_kind text,p_doc jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
 if p_doc is null or not public.studio_safe_text(p_doc) then return false;end if;
 if p_kind='tokens' then return jsonb_typeof(p_doc)='object' and octet_length(p_doc::text)<=30000;end if;
 return public.studio_valid_nodes(p_doc,0);
end $$;
revoke all on function public.studio_valid_style_value(text,text),public.studio_valid_style(jsonb),public.studio_valid_nodes(jsonb,int),public.studio_safe_text(jsonb),public.studio_valid_document(text,jsonb) from public;
grant execute on function public.studio_valid_style_value(text,text),public.studio_valid_style(jsonb),public.studio_valid_nodes(jsonb,int),public.studio_safe_text(jsonb),public.studio_valid_document(text,jsonb) to anon,authenticated;

create or replace function public.studio_valid_route(p_route text) returns boolean language sql immutable set search_path='' as $$
 select p_route ~ '^/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*){0,3}$' and p_route !~ '^/(api|auth|staff|admin|dashboard|sign|reset|account|newsletter|_next)(/|$)'
$$;
create or replace function public.studio_valid_placement(p jsonb) returns boolean language sql immutable set search_path='' as $$
 select p is null or (jsonb_typeof(p)='object' and (p->>'route') ~ '^/([a-zA-Z0-9_-]+/?)*$' and length(p->>'route')<=200
  and coalesce(p->>'anchor','') ~ '^[A-Za-z0-9._:-]{0,80}$' and coalesce(p->>'position','end') in ('before','after','start','end'))
$$;
create or replace function public.studio_valid_seo(p jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(p)='object' and octet_length(p::text)<=4000 and public.studio_safe_text(p)
$$;

-- ---------- Tables ----------
create table if not exists public.studio_documents(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('page','section','global','template','tokens')),
 title text not null check(length(btrim(title)) between 1 and 120),
 route text check(route is null or public.studio_valid_route(route)),
 placement jsonb check(public.studio_valid_placement(placement)),
 seo jsonb not null default '{}'::jsonb check(public.studio_valid_seo(seo)),
 draft jsonb not null default '[]'::jsonb,
 draft_rev integer not null default 1 check(draft_rev>0),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 sort integer not null default 0,
 created_by uuid references auth.users(id) default auth.uid(),
 updated_by uuid references auth.users(id) default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(public.studio_valid_document(kind,draft)),
 check((kind='page')=(route is not null)),
 check(kind='section' or placement is null)
);
create unique index if not exists studio_documents_live_route on public.studio_documents(route) where kind='page' and status<>'archived';
create unique index if not exists studio_documents_one_tokens on public.studio_documents(kind) where kind='tokens';
create index if not exists studio_documents_placement_route on public.studio_documents((placement->>'route')) where kind='section';

create table if not exists public.studio_versions(
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references public.studio_documents(id) on delete cascade,
 kind text not null check(kind in ('snapshot','published','unpublished')),
 title text not null,
 route text,
 placement jsonb,
 seo jsonb not null default '{}'::jsonb,
 tree jsonb not null,
 reason text not null check(length(btrim(reason)) between 3 and 500),
 publish_at timestamptz not null default now(),
 created_by uuid references auth.users(id) default auth.uid(),
 created_at timestamptz not null default now()
);
create index if not exists studio_versions_doc on public.studio_versions(document_id,created_at desc);
create index if not exists studio_versions_live on public.studio_versions(document_id,publish_at desc) where kind in ('published','unpublished');

create table if not exists public.studio_media(
 path text primary key check(length(path) between 2 and 400 and path ~ '^[A-Za-z0-9._~/%-]+$'),
 folder text not null default '' check(folder ~ '^[a-z0-9-]{0,40}(/[a-z0-9-]{1,40}){0,3}$'),
 alt text not null default '' check(length(alt)<=300),
 caption text not null default '' check(length(caption)<=300),
 focal_x smallint not null default 50 check(focal_x between 0 and 100),
 focal_y smallint not null default 50 check(focal_y between 0 and 100),
 width integer check(width is null or width between 1 and 20000),
 height integer check(height is null or height between 1 and 20000),
 updated_by uuid references auth.users(id) default auth.uid(),
 updated_at timestamptz not null default now()
);

create table if not exists public.studio_collection_items(
 id uuid primary key default gen_random_uuid(),
 collection text not null check(collection in ('testimonials','faqs','navigation','footer','announcements')),
 title text not null check(length(btrim(title)) between 1 and 200),
 data jsonb not null default '{}'::jsonb check(jsonb_typeof(data)='object' and octet_length(data::text)<=20000 and public.studio_safe_text(data)),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 sort integer not null default 0,
 publish_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) default auth.uid(),
 updated_at timestamptz not null default now()
);
create index if not exists studio_collection_items_live on public.studio_collection_items(collection,status,sort);

create table if not exists public.studio_redirects(
 id uuid primary key default gen_random_uuid(),
 from_path text not null unique check(from_path ~ '^/[A-Za-z0-9._~/-]{0,200}$' and from_path !~ '^/(api|_next|admin)(/|$)'),
 to_path text not null check(length(to_path)<=500 and (to_path ~ '^/[A-Za-z0-9._~/?=&#-]*$' or to_path ~ '^https://(www\.|portal\.|app\.)?landshopnigeria\.com(/[A-Za-z0-9._~/?=&#-]*)?$')),
 code smallint not null default 301 check(code in (301,302,307,308)),
 active boolean not null default true,
 note text not null default '' check(length(note)<=300),
 updated_by uuid references auth.users(id) default auth.uid(),
 updated_at timestamptz not null default now(),
 check(from_path<>to_path)
);

alter table public.studio_documents enable row level security;
alter table public.studio_versions enable row level security;
alter table public.studio_media enable row level security;
alter table public.studio_collection_items enable row level security;
alter table public.studio_redirects enable row level security;

-- Studio users read everything directly; documents and versions change only through the functions below.
create policy studio_documents_read on public.studio_documents for select to authenticated using((select public.studio_can(auth.uid(),'studio.edit')));
create policy studio_versions_read on public.studio_versions for select to authenticated using((select public.studio_can(auth.uid(),'studio.edit')));
grant select on public.studio_documents,public.studio_versions to authenticated;
-- Media notes, collections and redirects are simple records: editors write them directly (RLS + audit trigger).
create policy studio_media_all on public.studio_media for all to authenticated using((select public.studio_can(auth.uid(),'studio.edit'))) with check((select public.studio_can(auth.uid(),'studio.edit')) and (select public.studio_scope_allows(auth.uid(),'media',null)));
create policy studio_collections_read on public.studio_collection_items for select to authenticated using((select public.studio_can(auth.uid(),'studio.edit')));
create policy studio_collections_write on public.studio_collection_items for insert to authenticated with check((select public.studio_can(auth.uid(),'studio.edit')) and (select public.studio_scope_allows(auth.uid(),'content',null)) and (status<>'published' or (select public.studio_can(auth.uid(),'studio.publish'))));
create policy studio_collections_update on public.studio_collection_items for update to authenticated using((select public.studio_can(auth.uid(),'studio.edit')) and (select public.studio_scope_allows(auth.uid(),'content',null))) with check((select public.studio_can(auth.uid(),'studio.edit')) and (status<>'published' or (select public.studio_can(auth.uid(),'studio.publish'))));
create policy studio_collections_delete on public.studio_collection_items for delete to authenticated using((select public.studio_can(auth.uid(),'studio.publish')) and (select public.studio_scope_allows(auth.uid(),'content',null)));
create policy studio_redirects_read on public.studio_redirects for select to authenticated using((select public.studio_can(auth.uid(),'studio.edit')));
create policy studio_redirects_write on public.studio_redirects for all to authenticated using((select public.studio_can(auth.uid(),'studio.publish')) and (select public.studio_scope_allows(auth.uid(),'redirects',null))) with check((select public.studio_can(auth.uid(),'studio.publish')) and (select public.studio_scope_allows(auth.uid(),'redirects',null)));
grant select,insert,update,delete on public.studio_media,public.studio_collection_items,public.studio_redirects to authenticated;

create or replace function public.studio_record_audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'DELETE' then new.updated_by:=auth.uid();new.updated_at:=now();end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(auth.uid(),'studio_'||tg_table_name||'_'||lower(tg_op),
  jsonb_build_object('before',case when tg_op<>'INSERT' then to_jsonb(old) end,'after',case when tg_op<>'DELETE' then to_jsonb(new) end));
 return coalesce(new,old);
end $$;
revoke all on function public.studio_record_audit() from public,anon,authenticated;
create trigger studio_media_audit before insert or update or delete on public.studio_media for each row execute function public.studio_record_audit();
create trigger studio_collections_audit before insert or update or delete on public.studio_collection_items for each row execute function public.studio_record_audit();
create trigger studio_redirects_audit before insert or update or delete on public.studio_redirects for each row execute function public.studio_record_audit();

-- ---------- Functions used by the editor ----------
create or replace function public.studio_require(p_permission text) returns void language plpgsql stable security definer set search_path='' as $$
begin if not public.studio_can(auth.uid(),p_permission) then raise exception 'Visual Studio access required (%)',p_permission using errcode='42501';end if;end $$;
revoke all on function public.studio_require(text) from public,anon;

create or replace function public.studio_audit(p_event text,p_doc uuid,p_meta jsonb default '{}'::jsonb) returns void language sql security definer set search_path='' as $$
 insert into public.audit_events(actor_id,event_type,metadata) values(auth.uid(),'studio_'||p_event,coalesce(p_meta,'{}'::jsonb)||jsonb_build_object('document_id',p_doc))
$$;
revoke all on function public.studio_audit(text,uuid,jsonb) from public,anon,authenticated;

create or replace function public.studio_create_document(p_kind text,p_title text,p_route text default null,p_placement jsonb default null,p_draft jsonb default null,p_seo jsonb default '{}'::jsonb)
returns public.studio_documents language plpgsql security definer set search_path='' as $$
declare d public.studio_documents;
begin
 perform public.studio_require('studio.edit');
 insert into public.studio_documents(kind,title,route,placement,draft,seo) values(p_kind,btrim(p_title),case when p_kind='page' then p_route end,case when p_kind='section' then p_placement end,coalesce(p_draft,case when p_kind='tokens' then '{}'::jsonb else '[]'::jsonb end),coalesce(p_seo,'{}'::jsonb)) returning * into d;
 perform public.studio_audit('document_created',d.id,jsonb_build_object('kind',p_kind,'title',p_title,'route',p_route));
 return d;
end $$;

-- Autosave and manual save. p_expected must be the revision the editor loaded, so two people
-- (or two tabs) never overwrite each other silently.
create or replace function public.studio_save_draft(p_id uuid,p_expected integer,p_draft jsonb,p_title text default null,p_seo jsonb default null,p_placement jsonb default null,p_route text default null)
returns table(draft_rev integer,updated_at timestamptz) language plpgsql security definer set search_path='' as $$
declare d public.studio_documents;
begin
 perform public.studio_require('studio.edit');
 select * into d from public.studio_documents where id=p_id for update;
 if not found or d.status='archived' then raise exception 'Document not found' using errcode='P0002';end if;
 if d.draft_rev<>p_expected then raise exception 'This page was changed in another window (revision %). Reload to continue.',d.draft_rev using errcode='40001';end if;
 update public.studio_documents s set draft=p_draft,title=coalesce(nullif(btrim(p_title),''),s.title),seo=coalesce(p_seo,s.seo),
  placement=case when s.kind='section' then coalesce(p_placement,s.placement) else null end,
  route=case when s.kind='page' then coalesce(p_route,s.route) else null end,
  draft_rev=s.draft_rev+1,updated_by=auth.uid(),updated_at=now() where s.id=p_id;
 return query select s.draft_rev,s.updated_at from public.studio_documents s where s.id=p_id;
end $$;

create or replace function public.studio_snapshot(p_id uuid,p_reason text) returns public.studio_versions language plpgsql security definer set search_path='' as $$
declare d public.studio_documents;v public.studio_versions;
begin
 perform public.studio_require('studio.edit');
 select * into d from public.studio_documents where id=p_id;if not found then raise exception 'Document not found' using errcode='P0002';end if;
 insert into public.studio_versions(document_id,kind,title,route,placement,seo,tree,reason) values(d.id,'snapshot',d.title,d.route,d.placement,d.seo,d.draft,coalesce(nullif(btrim(p_reason),''),'Saved version')) returning * into v;
 perform public.studio_audit('version_saved',d.id,jsonb_build_object('version_id',v.id,'reason',p_reason));
 return v;
end $$;

-- Publish now, or schedule with a future p_publish_at. Publishing copies the draft; the draft stays as it is.
create or replace function public.studio_publish(p_id uuid,p_reason text,p_publish_at timestamptz default null) returns public.studio_versions language plpgsql security definer set search_path='' as $$
declare d public.studio_documents;v public.studio_versions;
begin
 perform public.studio_require('studio.publish');
 select * into d from public.studio_documents where id=p_id for update;
 if not found or d.status='archived' then raise exception 'Document not found' using errcode='P0002';end if;
 if p_publish_at is not null and p_publish_at>now()+interval '366 days' then raise exception 'Schedule within the next year';end if;
 insert into public.studio_versions(document_id,kind,title,route,placement,seo,tree,reason,publish_at)
  values(d.id,'published',d.title,d.route,d.placement,d.seo,d.draft,coalesce(nullif(btrim(p_reason),''),'Published'),greatest(coalesce(p_publish_at,now()),now())) returning * into v;
 update public.studio_documents set status='published',updated_at=now(),updated_by=auth.uid() where id=d.id;
 perform public.studio_audit(case when p_publish_at>now() then 'scheduled' else 'published' end,d.id,jsonb_build_object('version_id',v.id,'reason',p_reason,'publish_at',v.publish_at));
 return v;
end $$;

create or replace function public.studio_unpublish(p_id uuid,p_reason text) returns public.studio_versions language plpgsql security definer set search_path='' as $$
declare d public.studio_documents;v public.studio_versions;
begin
 perform public.studio_require('studio.publish');
 select * into d from public.studio_documents where id=p_id for update;if not found then raise exception 'Document not found' using errcode='P0002';end if;

 -- A new live version cancels any publish still waiting in the schedule.
 update public.studio_versions set kind='snapshot',reason=left(reason||' (schedule cancelled)',500) where document_id=d.id and kind='published' and publish_at>now();
 insert into public.studio_versions(document_id,kind,title,route,placement,seo,tree,reason) values(d.id,'unpublished',d.title,d.route,d.placement,d.seo,'[]'::jsonb,coalesce(nullif(btrim(p_reason),''),'Unpublished')) returning * into v;
 update public.studio_documents set status=case when status='archived' then 'archived' else 'draft' end,updated_at=now() where id=d.id;
 perform public.studio_audit('unpublished',d.id,jsonb_build_object('reason',p_reason));
 return v;
end $$;

-- Restore: an older version becomes the draft (nothing goes live). Rollback: an older version goes live now.
create or replace function public.studio_restore(p_version uuid) returns integer language plpgsql security definer set search_path='' as $$
declare v public.studio_versions;r integer;
begin
 perform public.studio_require('studio.edit');
 select * into v from public.studio_versions where id=p_version and kind<>'unpublished';if not found then raise exception 'Version not found' using errcode='P0002';end if;
 update public.studio_documents set draft=v.tree,seo=v.seo,draft_rev=draft_rev+1,updated_at=now(),updated_by=auth.uid() where id=v.document_id returning draft_rev into r;
 perform public.studio_audit('restored',v.document_id,jsonb_build_object('version_id',v.id));
 return r;
end $$;
create or replace function public.studio_rollback(p_version uuid,p_reason text) returns public.studio_versions language plpgsql security definer set search_path='' as $$
declare v public.studio_versions;n public.studio_versions;
begin
 perform public.studio_require('studio.publish');
 select * into v from public.studio_versions where id=p_version and kind<>'unpublished';if not found then raise exception 'Version not found' using errcode='P0002';end if;

 -- A new live version cancels any publish still waiting in the schedule.
 update public.studio_versions set kind='snapshot',reason=left(reason||' (schedule cancelled)',500) where document_id=v.document_id and kind='published' and publish_at>now();
 insert into public.studio_versions(document_id,kind,title,route,placement,seo,tree,reason) values(v.document_id,'published',v.title,v.route,v.placement,v.seo,v.tree,coalesce(nullif(btrim(p_reason),''),'Rolled back')) returning * into n;
 update public.studio_documents set status='published',updated_at=now() where id=v.document_id and status<>'archived';
 perform public.studio_audit('rolled_back',v.document_id,jsonb_build_object('from_version',v.id,'version_id',n.id));
 return n;
end $$;

create or replace function public.studio_archive(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.studio_require('studio.publish');
 perform public.studio_unpublish(p_id,coalesce(nullif(btrim(p_reason),''),'Deleted'));
 update public.studio_documents set status='archived',updated_at=now() where id=p_id and kind<>'tokens';
 perform public.studio_audit('archived',p_id,jsonb_build_object('reason',p_reason));
end $$;

create or replace function public.studio_duplicate(p_id uuid,p_title text,p_route text default null) returns public.studio_documents language plpgsql security definer set search_path='' as $$
declare d public.studio_documents;n public.studio_documents;
begin
 perform public.studio_require('studio.edit');
 select * into d from public.studio_documents where id=p_id and kind<>'tokens';if not found then raise exception 'Document not found' using errcode='P0002';end if;
 insert into public.studio_documents(kind,title,route,placement,draft,seo,sort) values(d.kind,btrim(p_title),case when d.kind='page' then p_route end,d.placement,d.draft,d.seo,d.sort+1) returning * into n;
 perform public.studio_audit('duplicated',n.id,jsonb_build_object('from',d.id));
 return n;
end $$;

create or replace function public.studio_cancel_schedule(p_version uuid) returns void language plpgsql security definer set search_path='' as $$
declare v public.studio_versions;
begin
 perform public.studio_require('studio.publish');
 update public.studio_versions set kind='snapshot',reason=left(reason||' (schedule cancelled)',500) where id=p_version and kind='published' and publish_at>now() returning * into v;
 if not found then raise exception 'No scheduled publish to cancel' using errcode='P0002';end if;
 perform public.studio_audit('schedule_cancelled',v.document_id,jsonb_build_object('version_id',v.id));
end $$;

-- Internal: no permission check, so it is not callable by signed-in users. Used by studio_set_grant and by the
-- staff invitation flow (its SECURITY DEFINER accept function applies the invite's Studio access).
create or replace function public.studio_grant_internal(p_user uuid,p_permission text,p_enabled boolean,p_scope text[] default '{}',p_by uuid default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_enabled then insert into public.studio_grants(user_id,permission,granted_by,scope) values(p_user,p_permission,p_by,coalesce(p_scope,'{}'))
  on conflict(user_id,permission) do update set scope=excluded.scope,granted_by=excluded.granted_by;
 else delete from public.studio_grants where user_id=p_user and permission=p_permission;end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(coalesce(p_by,auth.uid()),'studio_grant_'||case when p_enabled then 'added' else 'removed' end,jsonb_build_object('user_id',p_user,'permission',p_permission,'scope',p_scope));
end $$;
revoke all on function public.studio_grant_internal(uuid,text,boolean,text[],uuid) from public,anon,authenticated;
create or replace function public.studio_set_grant(p_user uuid,p_permission text,p_enabled boolean,p_scope text[] default '{}') returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.landshop_is_management(auth.uid()) then raise exception 'Management access required' using errcode='42501';end if;
 perform public.studio_grant_internal(p_user,p_permission,p_enabled,p_scope,auth.uid());
end $$;

revoke all on function public.studio_create_document(text,text,text,jsonb,jsonb,jsonb),public.studio_save_draft(uuid,integer,jsonb,text,jsonb,jsonb,text),public.studio_snapshot(uuid,text),
 public.studio_publish(uuid,text,timestamptz),public.studio_unpublish(uuid,text),public.studio_restore(uuid),public.studio_rollback(uuid,text),public.studio_archive(uuid,text),
 public.studio_duplicate(uuid,text,text),public.studio_cancel_schedule(uuid),public.studio_set_grant(uuid,text,boolean,text[]) from public,anon;
grant execute on function public.studio_create_document(text,text,text,jsonb,jsonb,jsonb),public.studio_save_draft(uuid,integer,jsonb,text,jsonb,jsonb,text),public.studio_snapshot(uuid,text),
 public.studio_publish(uuid,text,timestamptz),public.studio_unpublish(uuid,text),public.studio_restore(uuid),public.studio_rollback(uuid,text),public.studio_archive(uuid,text),
 public.studio_duplicate(uuid,text,text),public.studio_cancel_schedule(uuid),public.studio_set_grant(uuid,text,boolean,text[]) to authenticated;

-- Scope guard: every change to a document or its versions must fall inside the editor's scope.
-- Runs inside the SECURITY DEFINER functions too, because auth.uid() is still the signed-in editor.
create or replace function public.studio_doc_in_scope(p_kind text,p_route text,p_placement jsonb) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is null or p_kind='template' or public.studio_scope_allows(auth.uid(),
  case p_kind when 'tokens' then 'design' when 'global' then 'globals' else 'pages' end,
  case p_kind when 'page' then p_route when 'section' then p_placement->>'route' end)
$$;
revoke all on function public.studio_doc_in_scope(text,text,jsonb) from public,anon,authenticated;
create or replace function public.studio_scope_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare d public.studio_documents;
begin
 if tg_table_name='studio_documents' then
  if tg_op in ('UPDATE','DELETE') and not public.studio_doc_in_scope(old.kind,old.route,old.placement) then raise exception 'Your Visual Studio access does not cover this page' using errcode='42501';end if;
  if tg_op in ('INSERT','UPDATE') and not public.studio_doc_in_scope(new.kind,new.route,new.placement) then raise exception 'Your Visual Studio access does not cover this page' using errcode='42501';end if;
 else
  select * into d from public.studio_documents where id=coalesce(new.document_id,old.document_id);
  if found and not public.studio_doc_in_scope(d.kind,d.route,d.placement) then raise exception 'Your Visual Studio access does not cover this page' using errcode='42501';end if;
 end if;
 return coalesce(new,old);
end $$;
create trigger studio_documents_scope before insert or update or delete on public.studio_documents for each row execute function public.studio_scope_guard();
create trigger studio_versions_scope before insert or update on public.studio_versions for each row execute function public.studio_scope_guard();

-- Owner tools: list who has access, and give or take it by email (accounts must exist; staff invites create them).
create or replace function public.studio_list_grants() returns table(user_id uuid,email text,permission text,scope text[],created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select g.user_id,u.email::text,g.permission,g.scope,g.created_at from public.studio_grants g join auth.users u on u.id=g.user_id
 where public.landshop_is_management(auth.uid()) order by u.email,g.permission
$$;
create or replace function public.studio_grant_by_email(p_email text,p_permission text,p_scope text[] default '{}',p_enabled boolean default true) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
 if not public.landshop_is_management(auth.uid()) then raise exception 'Management access required' using errcode='42501';end if;
 select id into uid from auth.users where lower(email)=lower(btrim(p_email)) limit 1;
 if uid is null then raise exception 'No account uses this email yet. Invite them as staff first, then give access.' using errcode='P0002';end if;
 perform public.studio_set_grant(uid,p_permission,p_enabled,coalesce(p_scope,'{}'));
 return uid;
end $$;
revoke all on function public.studio_list_grants(),public.studio_grant_by_email(text,text,text[],boolean) from public,anon;
grant execute on function public.studio_list_grants(),public.studio_grant_by_email(text,text,text[],boolean) to authenticated;

-- ---------- What the public website reads ----------
-- Live = newest published/unpublished version whose publish_at has passed, if it is 'published'.
create or replace function public.studio_public_documents(p_route text) returns table(id uuid,kind text,title text,route text,placement jsonb,seo jsonb,tree jsonb)
language sql stable security definer set search_path='' as $$
 with live as (
  select distinct on (v.document_id) v.document_id,v.kind as vkind,v.title,v.route,v.placement,v.seo,v.tree
  from public.studio_versions v join public.studio_documents d on d.id=v.document_id
  where v.kind in ('published','unpublished') and v.publish_at<=now() and d.status<>'archived'
  order by v.document_id,v.publish_at desc,v.created_at desc
 )
 select d.id,d.kind,l.title,l.route,l.placement,l.seo,l.tree from live l join public.studio_documents d on d.id=l.document_id
 where l.vkind='published' and (
  (d.kind='page' and l.route=p_route) or (d.kind='section' and l.placement->>'route'=p_route) or d.kind in ('global','tokens')
 )
 order by d.sort,d.created_at
$$;
create or replace function public.studio_public_routes() returns table(route text,title text,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
 select d.route,d.title,max(v.publish_at) from public.studio_documents d join public.studio_versions v on v.document_id=d.id and v.kind='published' and v.publish_at<=now()
 where d.kind='page' and d.status='published' group by d.route,d.title
$$;
create or replace function public.studio_public_collection(p_collection text) returns table(id uuid,title text,data jsonb,sort integer)
language sql stable security definer set search_path='' as $$
 select id,title,data,sort from public.studio_collection_items where collection=p_collection and status='published' and publish_at<=now() order by sort,title
$$;
create or replace function public.studio_public_redirects() returns table(from_path text,to_path text,code smallint)
language sql stable security definer set search_path='' as $$ select from_path,to_path,code from public.studio_redirects where active $$;
revoke all on function public.studio_public_documents(text),public.studio_public_routes(),public.studio_public_collection(text),public.studio_public_redirects() from public;
grant execute on function public.studio_public_documents(text),public.studio_public_routes(),public.studio_public_collection(text),public.studio_public_redirects() to anon,authenticated;

-- ---------- Media storage: Studio editors manage the public website bucket ----------
drop policy if exists studio_media_insert on storage.objects;
create policy studio_media_insert on storage.objects for insert to authenticated with check(bucket_id='landshop-website-public' and (select public.studio_can(auth.uid(),'studio.edit')) and (select public.studio_scope_allows(auth.uid(),'media',null)));
drop policy if exists studio_media_update on storage.objects;
create policy studio_media_update on storage.objects for update to authenticated using(bucket_id='landshop-website-public' and (select public.studio_can(auth.uid(),'studio.edit'))) with check(bucket_id='landshop-website-public' and (select public.studio_can(auth.uid(),'studio.edit')) and (select public.studio_scope_allows(auth.uid(),'media',null)));
drop policy if exists studio_media_delete on storage.objects;
create policy studio_media_delete on storage.objects for delete to authenticated using(bucket_id='landshop-website-public' and (select public.studio_can(auth.uid(),'studio.publish')) and (select public.studio_scope_allows(auth.uid(),'media',null)));

-- ---------- Coded-page editor: accept the longhand properties the new inspector writes ----------
create or replace function public.landshop_valid_page_style(p_text text) returns boolean language plpgsql immutable set search_path='' as $$
declare j jsonb; section record; prop record; t text[]; w text; part text;
 grad constant text := '^(((repeating-)?(linear|radial|conic)-gradient\([-#a-zA-Z0-9.% ,()]+\))\s*,?\s*)+$';
 motion constant text := '^([0-9]{1,2}(\.[0-9]{1,3})?m?s|infinite|[0-9]{1,2}|linear|ease|ease-in|ease-out|ease-in-out|both|forwards|backwards|none|normal|reverse|alternate|alternate-reverse|running|paused)$';
 trans constant text := '^(all|color|background|background-color|background-position|border-color|box-shadow|opacity|transform|filter|width|height|[0-9]{1,2}(\.[0-9]{1,3})?m?s|linear|ease|ease-in|ease-out|ease-in-out)$';
begin
 if octet_length(p_text)>12000 then return false;end if;
 j:=p_text::jsonb;if jsonb_typeof(j)<>'object' then return false;end if;
 for section in select * from jsonb_each(j) loop
  if section.key not in ('base','tablet','mobile','hover','active') or jsonb_typeof(section.value)<>'object' then return false;end if;
  for prop in select * from jsonb_each_text(section.value) loop
   if prop.key='background-image' then
    if not ((length(prop.value)<=300 and prop.value ~ '^url\((https://(www\.)?landshopnigeria\.com|https://iwkfagzkogzidrbbezds\.supabase\.co/storage/v1/object/public/landshop-website-public)?/[A-Za-z0-9._/-]+\)$')
            or (length(prop.value)<=600 and prop.value ~ grad and prop.value !~* '(url|expression|image-set|element\(|attr\(|env\()')) then return false;end if;
    continue;
   end if;
   if prop.key in ('color','background-color','background','background-size','background-position','background-repeat','background-attachment',
     'font-size','font-weight','font-family','font-style','line-height','letter-spacing','text-align','text-transform','text-decoration','text-shadow',
     'padding','margin','gap','border','border-color','border-width','border-style','border-radius','box-shadow','outline','opacity','transform','filter',
     'backdrop-filter','cursor','display','grid-template-columns','flex-direction','flex-wrap','align-items','justify-content','width','max-width','min-width',
     'height','min-height','overflow','order','transition','animation','animation-timeline') then
    if length(prop.value)>(case when prop.key in ('background','box-shadow','text-shadow') then 600 else 200 end)
       or prop.value !~ '^[-#a-zA-Z0-9.% ,()_]+$' or prop.value ~* '(url|expression|image-set|element\(|attr\(|env\()' then return false;end if;
    if prop.key='background' and not (prop.value ~ '^[a-zA-Z]+$' or prop.value ~ '^#[0-9a-fA-F]{3,8}$' or prop.value ~ '^rgba?\(' or prop.value ~ grad) then return false;end if;
    if prop.key='animation-timeline' and prop.value not in ('auto','view()') then return false;end if;
    if prop.key='animation' then
     t:=regexp_split_to_array(btrim(prop.value),'\s+');
     if array_length(t,1)>7 or t[1] not in ('ls-fx-fade-in','ls-fx-fade-up','ls-fx-fade-down','ls-fx-slide-left','ls-fx-slide-right','ls-fx-zoom-in',
       'ls-fx-float','ls-fx-pulse','ls-fx-glow','ls-fx-gradient-shift','ls-fx-spin','ls-fx-shake') then return false;end if;
     foreach w in array t[2:] loop if w !~ motion then return false;end if;end loop;
    end if;
    if prop.key='transition' then
     if array_length(string_to_array(prop.value,','),1)>4 then return false;end if;
     foreach part in array string_to_array(prop.value,',') loop
      t:=regexp_split_to_array(btrim(part),'\s+');
      if array_length(t,1)>4 then return false;end if;
      foreach w in array t loop if w !~ trans then return false;end if;end loop;
     end loop;
    end if;
   elsif prop.key<>'-ls-text-gradient' and public.studio_valid_style_value(prop.key,prop.value) then
    null; -- Longhand properties from Visual Studio (per side, per corner, position, z-index, ...).
   else
    return false;
   end if;
  end loop;end loop;
 return true;
exception when others then return false;
end $$;

-- ---------- Final execute permissions, one statement per function (checked by verify-landshop-privileged-rpc-migrations.py) ----------
-- Public read functions return published website content only. Internal helpers are for other definer functions and the service role.
revoke all on function public.studio_archive(uuid,text) from public, anon, authenticated;
grant execute on function public.studio_archive(uuid,text) to authenticated;
revoke all on function public.studio_audit(text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.studio_audit(text,uuid,jsonb) to service_role;
revoke all on function public.studio_can(uuid,text) from public, anon, authenticated;
grant execute on function public.studio_can(uuid,text) to authenticated;
revoke all on function public.studio_cancel_schedule(uuid) from public, anon, authenticated;
grant execute on function public.studio_cancel_schedule(uuid) to authenticated;
revoke all on function public.studio_create_document(text,text,text,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.studio_create_document(text,text,text,jsonb,jsonb,jsonb) to authenticated;
revoke all on function public.studio_doc_in_scope(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.studio_doc_in_scope(text,text,jsonb) to service_role;
revoke all on function public.studio_duplicate(uuid,text,text) from public, anon, authenticated;
grant execute on function public.studio_duplicate(uuid,text,text) to authenticated;
revoke all on function public.studio_grant_by_email(text,text,text[],boolean) from public, anon, authenticated;
grant execute on function public.studio_grant_by_email(text,text,text[],boolean) to authenticated;
revoke all on function public.studio_grant_internal(uuid,text,boolean,text[],uuid) from public, anon, authenticated;
grant execute on function public.studio_grant_internal(uuid,text,boolean,text[],uuid) to service_role;
revoke all on function public.studio_list_grants() from public, anon, authenticated;
grant execute on function public.studio_list_grants() to authenticated;
revoke all on function public.studio_public_collection(text) from public, anon, authenticated;
grant execute on function public.studio_public_collection(text) to anon, authenticated;
revoke all on function public.studio_public_documents(text) from public, anon, authenticated;
grant execute on function public.studio_public_documents(text) to anon, authenticated;
revoke all on function public.studio_public_redirects() from public, anon, authenticated;
grant execute on function public.studio_public_redirects() to anon, authenticated;
revoke all on function public.studio_public_routes() from public, anon, authenticated;
grant execute on function public.studio_public_routes() to anon, authenticated;
revoke all on function public.studio_publish(uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.studio_publish(uuid,text,timestamptz) to authenticated;
revoke all on function public.studio_record_audit() from public, anon, authenticated;
revoke all on function public.studio_require(text) from public, anon, authenticated;
grant execute on function public.studio_require(text) to service_role;
revoke all on function public.studio_restore(uuid) from public, anon, authenticated;
grant execute on function public.studio_restore(uuid) to authenticated;
revoke all on function public.studio_rollback(uuid,text) from public, anon, authenticated;
grant execute on function public.studio_rollback(uuid,text) to authenticated;
revoke all on function public.studio_save_draft(uuid,integer,jsonb,text,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.studio_save_draft(uuid,integer,jsonb,text,jsonb,jsonb,text) to authenticated;
revoke all on function public.studio_scope_allows(uuid,text,text) from public, anon, authenticated;
grant execute on function public.studio_scope_allows(uuid,text,text) to authenticated;
revoke all on function public.studio_scope_guard() from public, anon, authenticated;
revoke all on function public.studio_set_grant(uuid,text,boolean,text[]) from public, anon, authenticated;
grant execute on function public.studio_set_grant(uuid,text,boolean,text[]) to authenticated;
revoke all on function public.studio_snapshot(uuid,text) from public, anon, authenticated;
grant execute on function public.studio_snapshot(uuid,text) to authenticated;
revoke all on function public.studio_unpublish(uuid,text) from public, anon, authenticated;
grant execute on function public.studio_unpublish(uuid,text) to authenticated;
