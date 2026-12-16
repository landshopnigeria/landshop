-- Owner request 16 Dec 2026 (round 7): the website's "From our archive" carousel and the
-- partner logo band are managed from the admin CMS. Admins add photos, videos and YouTube
-- links to the archive, and logos to the partner band. Additive only.

create table if not exists public.landshop_site_media_items(
 id uuid primary key default gen_random_uuid(),
 collection text not null check (collection in ('archive','partner_logos')),
 kind text not null check (kind in ('image','video','youtube')),
 url text not null check (length(url)<=500 and url !~ '[[:cntrl:][:space:]\\"''<>]'),
 caption text not null default '' check (length(caption)<=300),
 position integer not null default 0 check (position between 0 and 10000),
 active boolean not null default true,
 created_by uuid references auth.users(id) on delete set null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 -- Photos and videos come only from the Landshop site or its public website bucket;
 -- YouTube items are a watch, short or youtu.be link. Logos are photos only.
 check (
  (kind in ('image','video') and (url ~ '^/[A-Za-z0-9._/-]+$'
    or url ~ '^https://(www[.])?landshopnigeria[.]com/[A-Za-z0-9._/-]+$'
    or url ~ '^https://iwkfagzkogzidrbbezds[.]supabase[.]co/storage/v1/object/public/landshop-website-public/[A-Za-z0-9._/-]+$'))
  or (kind='youtube' and url ~ '^https://(www[.]|m[.])?(youtube[.]com/(watch[?]v=|shorts/|embed/)|youtu[.]be/)[A-Za-z0-9_-]{6,20}([?&][A-Za-z0-9_=&-]*)?$')
 ),
 check (collection<>'partner_logos' or kind='image')
);
create index if not exists landshop_site_media_items_order on public.landshop_site_media_items(collection,position,created_at);

alter table public.landshop_site_media_items enable row level security;
drop policy if exists site_media_public_read on public.landshop_site_media_items;
create policy site_media_public_read on public.landshop_site_media_items for select to anon,authenticated
 using (active or (select public.landshop_is_management(auth.uid())));
drop policy if exists site_media_manage on public.landshop_site_media_items;
create policy site_media_manage on public.landshop_site_media_items for all to authenticated
 using ((select public.landshop_is_management(auth.uid())))
 with check ((select public.landshop_is_management(auth.uid())));

revoke all on public.landshop_site_media_items from anon,authenticated;
grant select on public.landshop_site_media_items to anon,authenticated;
grant insert,update,delete on public.landshop_site_media_items to authenticated;

create or replace function public.landshop_site_media_touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at:=now(); return new; end $$;
drop trigger if exists landshop_site_media_touch on public.landshop_site_media_items;
create trigger landshop_site_media_touch before update on public.landshop_site_media_items
 for each row execute function public.landshop_site_media_touch();

-- Start the archive with the photos the projects page already shows, so admins can reorder or remove them.
insert into public.landshop_site_media_items(collection,kind,url,caption,position,created_by)
select 'archive','image',v.url,v.caption,v.pos,null from (values
 ('/owner/2026/merit-park-archival-signage.jpg','Merit Park, the original estate signage',10),
 ('/media/maiyegun0.webp','Maiyegun Beach Estate',20),
 ('/estates/green-island/site-progress-1.webp','Green Island, estate signage on site',30),
 ('/estates/green-island/site-progress-2.webp','Green Island from the air',40),
 ('/estates/maiyegun-beach-estate/oceanfront-development.webp','Maiyegun Beach Estate, beachside roads',50),
 ('/estates/maiyegun-beach-estate/coastal-road.webp','Maiyegun Beach Estate, the coastal road',60)
) as v(url,caption,pos)
where not exists (select 1 from public.landshop_site_media_items where collection='archive');
