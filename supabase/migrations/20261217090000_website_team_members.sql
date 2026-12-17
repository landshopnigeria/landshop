-- Owner round 8 (17 Dec 2026): the team on the About and Our team pages is edited in the
-- admin CMS (name, position, bio, photo, LinkedIn, X, Instagram). Additive only.
-- The website shows its built-in placeholders until at least one active row exists.

create table if not exists public.landshop_site_team_members(
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(btrim(name)) between 1 and 120),
 role text not null check (length(btrim(role)) between 1 and 120),
 bio text not null default '' check (length(bio)<=1200),
 photo_url text check (photo_url is null or (length(photo_url)<=500 and (photo_url ~ '^/[A-Za-z0-9._/-]+$'
   or photo_url ~ '^https://iwkfagzkogzidrbbezds[.]supabase[.]co/storage/v1/object/public/landshop-website-public/[A-Za-z0-9._/-]+$'))),
 linkedin_url text check (linkedin_url is null or linkedin_url ~ '^https://([a-z]{2,3}[.])?linkedin[.]com/[A-Za-z0-9._/%-]+/?$'),
 x_url text check (x_url is null or x_url ~ '^https://(www[.])?(x|twitter)[.]com/[A-Za-z0-9_]{1,30}/?$'),
 instagram_url text check (instagram_url is null or instagram_url ~ '^https://(www[.])?instagram[.]com/[A-Za-z0-9._]{1,40}/?$'),
 position integer not null default 0 check (position between 0 and 10000),
 active boolean not null default true,
 created_by uuid references auth.users(id) on delete set null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists landshop_site_team_members_order on public.landshop_site_team_members(position,created_at);

alter table public.landshop_site_team_members enable row level security;
-- Anyone may read active rows (no function call, so the anonymous role can evaluate it).
drop policy if exists site_team_public_read on public.landshop_site_team_members;
create policy site_team_public_read on public.landshop_site_team_members for select to anon,authenticated using (active);
drop policy if exists site_team_manage on public.landshop_site_team_members;
create policy site_team_manage on public.landshop_site_team_members for all to authenticated
 using ((select public.landshop_is_management(auth.uid())))
 with check ((select public.landshop_is_management(auth.uid())));

revoke all on public.landshop_site_team_members from anon,authenticated;
grant select on public.landshop_site_team_members to anon,authenticated;
grant insert,update,delete on public.landshop_site_team_members to authenticated;

drop trigger if exists landshop_site_team_touch on public.landshop_site_team_members;
create trigger landshop_site_team_touch before update on public.landshop_site_team_members
 for each row execute function public.landshop_site_media_touch();
