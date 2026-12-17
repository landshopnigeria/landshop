-- Landshop staff invitations and delegated (permission-scoped) admin access.
-- Owner request 17 Dec 2026: invite staff by email and give each person exactly the access
-- they need, e.g. only the website editor, only website photos, or many areas at once.
-- Depends on 20261217120000_landshop_platform_foundation.sql (permission catalogue).
-- Not destructive: adds tables/functions and widens website write policies from
-- "management only" to "management OR the matching website permission".

-- 1. Finer permissions for delegated staff.
insert into public.landshop_permissions(key,label,sensitive) values
 ('website.pages','Edit website pages and text',false),
 ('website.media','Manage website photos, archive and partner logos',false),
 ('website.team','Edit the leadership and team section',false),
 ('comments.moderate','Moderate article comments',false),
 ('messages.manage','Manage automatic messages and email templates',true),
 ('automation.manage','Manage workflow automation',true),
 ('properties.manage','Manage properties, estates and inspections',true),
 ('staff.invite','Invite staff and set their access',true)
on conflict(key) do update set label=excluded.label,sensitive=excluded.sensitive;
insert into public.landshop_role_permissions(role,permission)
select r.role,p.key from (values('owner'),('ceo'),('founder'),('admin'),('technology_officer')) r(role)
cross join public.landshop_permissions p
on conflict do nothing;
insert into public.landshop_role_permissions(role,permission) values
 ('social_media_manager','website.pages'),('social_media_manager','website.media'),('social_media_manager','website.team'),('social_media_manager','comments.moderate'),
 ('marketing','website.pages'),('marketing','website.media'),('customer_service_manager','comments.moderate'),('operations','properties.manage')
on conflict do nothing;

-- 2. A personal grant now only counts while the person is an active Landshop team member.
--    A personal block (granted=false) always wins.
create or replace function public.landshop_has_permission(p_user uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null
 and not exists(select 1 from public.landshop_account_controls c where c.user_id=p_user and c.state<>'active')
 and case
  when exists(select 1 from public.landshop_user_permissions g where g.user_id=p_user and g.permission=p_permission and not g.granted
              and (g.expires_at is null or g.expires_at>now())) then false
  when exists(select 1 from public.landshop_user_permissions g where g.user_id=p_user and g.permission=p_permission and g.granted
              and (g.expires_at is null or g.expires_at>now()))
   and exists(select 1 from public.organization_members m join public.organizations o on o.id=m.organization_id
              where m.user_id=p_user and m.status='active' and o.kind='landshop') then true
  else exists(select 1 from public.organization_members m
    join public.organizations o on o.id=m.organization_id
    join public.landshop_role_permissions rp on rp.role=m.role and rp.permission=p_permission
    where m.user_id=p_user and m.status='active' and o.kind='landshop'
      and (m.role='owner' or public.landshop_is_management(p_user)
        or exists(select 1 from public.landshop_staff_profiles s where s.user_id=p_user and s.kyc_state='approved' and s.employment_state='active')))
 end
$$;
revoke all on function public.landshop_has_permission(uuid,text) from public,anon;
grant execute on function public.landshop_has_permission(uuid,text) to authenticated;

-- 3. Which admin pages each permission opens. Longest matching prefix wins; unmapped pages stay management-only.
create table if not exists public.landshop_admin_routes(
 prefix text primary key check(prefix ~ '^/admin(/[a-z0-9-]+)*$'),
 permission text not null references public.landshop_permissions(key) on delete cascade,
 label text not null
);
alter table public.landshop_admin_routes enable row level security;
revoke all on public.landshop_admin_routes from anon,authenticated;
grant select on public.landshop_admin_routes to authenticated;
drop policy if exists landshop_admin_routes_read on public.landshop_admin_routes;
create policy landshop_admin_routes_read on public.landshop_admin_routes for select to authenticated using(true);
insert into public.landshop_admin_routes(prefix,permission,label) values
 ('/admin/content','website.pages','Website editor'),
 ('/admin/content/collections','website.media','Archive, partner logos and team'),
 ('/admin/studio','studio.edit','Visual Studio'),
 ('/admin/comments','comments.moderate','Article comments'),
 ('/admin/customers','customers.view','Customers'),
 ('/admin/checks','customers.view','Suspicious entries'),
 ('/admin/inbox','customers.view','Everything received'),
 ('/admin/customer-activity','customers.view','Customer activity'),
 ('/admin/applications','applications.view','Applications'),
 ('/admin/kyc','kyc.view','KYC & compliance'),
 ('/admin/documents','documents.review','Customer documents'),
 ('/admin/support','support.manage','Support inbox'),
 ('/admin/enquiries','support.manage','Enquiries'),
 ('/admin/contact','support.manage','Contact queue'),
 ('/admin/surveys','support.manage','Client surveys'),
 ('/admin/referrals','referrals.view','Referral network'),
 ('/admin/reports/referrals','referrals.view','Referral trees'),
 ('/admin/rewards','rewards.manage','Referral rewards'),
 ('/admin/exports','exports.run','Exports'),
 ('/admin/investments','investments.view','Investments & projects'),
 ('/admin/projections','projections.manage','Projection assumptions'),
 ('/admin/messages','messages.manage','Automatic messages'),
 ('/admin/communications','messages.manage','Email templates and delivery'),
 ('/admin/newsletter','messages.manage','Newsletter'),
 ('/admin/automation','automation.manage','Workflow studio'),
 ('/admin/automation-centre','automation.manage','Automation Centre'),
 ('/admin/properties','properties.manage','Properties and inspections'),
 ('/admin/seven-cities','properties.manage','Land allocation'),
 ('/admin/audit','audit.view','Audit trail'),
 ('/admin/permissions','settings.permissions','Permissions'),
 ('/admin/staff','staff.invite','Staff & invitations')
on conflict(prefix) do update set permission=excluded.permission,label=excluded.label;

create or replace function public.landshop_admin_route_allowed(p_path text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_perm text; v_path text:=lower(split_part(coalesce(p_path,''),'?',1));
begin
 if me is null then return false; end if;
 if public.landshop_is_management(me) then return true; end if;
 if v_path !~ '^/admin(/|$)' then return false; end if;
 if v_path in ('/admin','/admin/') then
  return exists(select 1 from public.landshop_admin_routes r where public.landshop_has_permission(me,r.permission));
 end if;
 select r.permission into v_perm from public.landshop_admin_routes r
 where v_path=r.prefix or v_path like r.prefix||'/%' order by length(r.prefix) desc limit 1;
 return v_perm is not null and public.landshop_has_permission(me,v_perm);
end $$;
revoke all on function public.landshop_admin_route_allowed(text) from public,anon;
grant execute on function public.landshop_admin_route_allowed(text) to authenticated;

-- Admin pages this person may open (all for management), used to trim the navigation.
create or replace function public.landshop_my_admin_routes()
returns table(prefix text,label text) language sql stable security definer set search_path='' as $$
 select r.prefix,r.label from public.landshop_admin_routes r
 where public.landshop_is_management((select auth.uid())) or public.landshop_has_permission((select auth.uid()),r.permission)
 order by r.prefix
$$;
revoke all on function public.landshop_my_admin_routes() from public,anon;
grant execute on function public.landshop_my_admin_routes() to authenticated;

-- 4. Website writes: management, or the matching website permission (or Studio editing).
create or replace function public.landshop_can_edit_website(p_user uuid,p_area text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null and (public.landshop_is_management(p_user)
  or public.landshop_has_permission(p_user,'website.'||p_area)
  or public.landshop_has_permission(p_user,'studio.edit'))
$$;
revoke all on function public.landshop_can_edit_website(uuid,text) from public,anon;
grant execute on function public.landshop_can_edit_website(uuid,text) to authenticated;

drop policy if exists published_site_content on public.landshop_site_content;
create policy published_site_content on public.landshop_site_content for select to anon,authenticated
 using(state='published' or (select public.landshop_can_edit_website(auth.uid(),'pages')));
drop policy if exists managed_site_content_read on public.landshop_site_content;
create policy managed_site_content_read on public.landshop_site_content as restrictive for select to anon,authenticated
 using((select public.landshop_can_edit_website(auth.uid(),'pages')));
drop policy if exists managed_site_content_insert on public.landshop_site_content;
create policy managed_site_content_insert on public.landshop_site_content for insert to authenticated
 with check(updated_by=(select auth.uid()) and (select public.landshop_can_edit_website(auth.uid(),'pages')));
drop policy if exists managed_site_content_update on public.landshop_site_content;
create policy managed_site_content_update on public.landshop_site_content for update to authenticated
 using((select public.landshop_can_edit_website(auth.uid(),'pages')))
 with check(updated_by=(select auth.uid()) and (select public.landshop_can_edit_website(auth.uid(),'pages')));

create or replace function public.landshop_site_content_save(p_route text,p_selector text,p_kind text,p_node integer,p_original text,p_replacement text,p_state text,p_expected integer,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result public.landshop_site_content;
begin
 if auth.uid() is null or not public.landshop_can_edit_website(auth.uid(),'pages') then raise exception 'Website editing access required' using errcode='42501';end if;
 if p_expected=0 then
  insert into public.landshop_site_content(route,selector,kind,node_index,original,replacement,state,reason) values(p_route,p_selector,p_kind,p_node,p_original,p_replacement,p_state,p_reason) returning * into result;
 else
  update public.landshop_site_content set replacement=p_replacement,state=p_state,reason=p_reason,updated_by=auth.uid() where route=p_route and selector=p_selector and kind=p_kind and node_index=p_node and original=p_original and version=p_expected returning * into result;
  if not found then raise exception 'Revision conflict. Reload this page before saving.' using errcode='40001';end if;
 end if;
 return to_jsonb(result);
end $$;
revoke all on function public.landshop_site_content_save(text,text,text,integer,text,text,text,integer,text) from public,anon;
grant execute on function public.landshop_site_content_save(text,text,text,integer,text,text,text,integer,text) to authenticated;

drop policy if exists site_media_manage on public.landshop_site_media_items;
create policy site_media_manage on public.landshop_site_media_items for all to authenticated
 using((select public.landshop_can_edit_website(auth.uid(),'media'))) with check((select public.landshop_can_edit_website(auth.uid(),'media')));
drop policy if exists site_team_manage on public.landshop_site_team_members;
create policy site_team_manage on public.landshop_site_team_members for all to authenticated
 using((select public.landshop_can_edit_website(auth.uid(),'team'))) with check((select public.landshop_can_edit_website(auth.uid(),'team')));
drop policy if exists website_photos_upload on storage.objects;
create policy website_photos_upload on storage.objects for insert to authenticated with check(bucket_id='landshop-website-public'
 and ((select public.landshop_can_edit_website(auth.uid(),'media')) or (select public.landshop_can_edit_website(auth.uid(),'pages')) or (select public.landshop_can_edit_website(auth.uid(),'team')))
 and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists website_photos_delete on storage.objects;
create policy website_photos_delete on storage.objects for delete to authenticated using(bucket_id='landshop-website-public'
 and (select public.landshop_can_edit_website(auth.uid(),'media')));

-- 5. Staff invitations: single-use link, bound to one email, expires, audited.
create table if not exists public.landshop_staff_invitations(
 id uuid primary key default gen_random_uuid(),
 email text not null check(email=lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email)<=254),
 full_name text check(full_name is null or length(btrim(full_name)) between 2 and 120),
 role text not null default 'staff',
 permissions text[] not null default '{}',
 -- Optional Visual Studio scope (page prefixes or globals/design/media/content/redirects); empty = everything.
 studio_scope text[] not null default '{}',
 note text check(note is null or length(note)<=1000),
 token_hash text not null unique,
 status text not null default 'pending' check(status in ('pending','accepted','revoked')),
 expires_at timestamptz not null,
 invited_by uuid not null references auth.users(id),
 accepted_by uuid references auth.users(id),
 accepted_at timestamptz,
 revoked_by uuid references auth.users(id),
 revoked_at timestamptz,
 revoke_reason text,
 created_at timestamptz not null default now()
);
create index if not exists staff_invitations_email_idx on public.landshop_staff_invitations(email,status);
create index if not exists staff_invitations_invited_by_idx on public.landshop_staff_invitations(invited_by);
create index if not exists staff_invitations_accepted_by_idx on public.landshop_staff_invitations(accepted_by);
create index if not exists staff_invitations_revoked_by_idx on public.landshop_staff_invitations(revoked_by);
alter table public.landshop_staff_invitations enable row level security;
revoke all on public.landshop_staff_invitations from anon,authenticated;
grant select(id,email,full_name,role,permissions,studio_scope,note,status,expires_at,invited_by,accepted_by,accepted_at,revoked_at,revoke_reason,created_at) on public.landshop_staff_invitations to authenticated;
drop policy if exists staff_invitations_read on public.landshop_staff_invitations;
create policy staff_invitations_read on public.landshop_staff_invitations for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'staff.invite')));

create or replace function landshop_internal.staff_invite_token()
returns text language sql volatile set search_path='' as $$ select encode(extensions.gen_random_bytes(24),'hex') $$;
revoke all on function landshop_internal.staff_invite_token() from public,anon,authenticated;

-- Writes the invitation email event (sent only when the email channel is switched on).
create or replace function landshop_internal.staff_invite_message(p_invite public.landshop_staff_invitations,p_token text)
returns void language plpgsql security definer set search_path='' as $$
declare v_contact uuid;
begin
 insert into public.landshop_comm_contacts(email,full_name,source,source_ref)
 values(p_invite.email,p_invite.full_name,'staff_import',p_invite.id)
 on conflict(email) do update set full_name=coalesce(public.landshop_comm_contacts.full_name,excluded.full_name),updated_at=now()
 returning id into v_contact;
 perform public.landshop_comm_record(v_contact,null,'staff_invitation',null,'staff_invitations',p_invite.id,'invited',
  jsonb_build_object('full_name',coalesce(p_invite.full_name,''),'invite_url','https://app.landshopnigeria.com/staff/invite?token='||p_token,
   'role',initcap(replace(p_invite.role,'_',' ')),'access',(select coalesce(string_agg(p.label,', ' order by p.label),'Team access') from public.landshop_permissions p where p.key=any(p_invite.permissions)),
   'expires',to_char(p_invite.expires_at at time zone 'Africa/Lagos','DD Mon YYYY')),null,null);
exception when others then
 -- The link is still returned to the inviter; a messaging problem must never block the invitation.
 null;
end $$;
revoke all on function landshop_internal.staff_invite_message(public.landshop_staff_invitations,text) from public,anon,authenticated;

create or replace function public.landshop_admin_invite_staff(p_email text,p_full_name text,p_role text,p_permissions text[],p_note text,p_days integer default 7,p_studio_scope text[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_owner boolean; v_token text; v public.landshop_staff_invitations; v_bad text; v_email text:=lower(btrim(coalesce(p_email,'')));
begin
 if not public.landshop_has_permission(me,'staff.invite') then raise exception 'Permission required: staff.invite' using errcode='42501'; end if;
 v_owner:=exists(select 1 from public.organization_members m join public.organizations o on o.id=m.organization_id where m.user_id=me and m.role='owner' and m.status='active' and o.kind='landshop');
 if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email)>254 then raise exception 'Enter a valid email address'; end if;
 if p_days not between 1 and 30 then raise exception 'Links last 1 to 30 days'; end if;
 if p_role is null or p_role not in ('staff','viewer','executive','operations','finance','head_finance','hr','hr_officer','social_media_manager','customer_service_manager','department_manager','sales','legal','surveyor','marketing','security','intern','youth_corps') then
  raise exception 'Choose a staff role. Management roles are assigned by the owner under Staff & roles.'; end if;
 if coalesce(array_length(p_permissions,1),0)=0 then raise exception 'Choose at least one area this person may use'; end if;
 select string_agg(x,', ') into v_bad from unnest(p_permissions) x where not exists(select 1 from public.landshop_permissions p where p.key=x);
 if v_bad is not null then raise exception 'Unknown access: %',v_bad; end if;
 -- Nobody can hand out access they do not hold themselves (owners hold everything).
 select string_agg(x,', ') into v_bad from unnest(p_permissions) x where not v_owner and not public.landshop_has_permission(me,x);
 if v_bad is not null then raise exception 'You cannot grant access you do not have: %',v_bad; end if;
 if exists(select 1 from auth.users u where lower(u.email)=v_email and u.id=me) then raise exception 'You cannot invite yourself'; end if;
 update public.landshop_staff_invitations set status='revoked',revoked_by=me,revoked_at=now(),revoke_reason='Replaced by a new invitation'
 where email=v_email and status='pending';
 v_token:=landshop_internal.staff_invite_token();
 if exists(select 1 from unnest(coalesce(p_studio_scope,'{}')) x where x !~ '^(/[a-z0-9/_-]*|globals|design|media|content|redirects)$') then raise exception 'Studio scope items are page paths like /offers or one of globals, design, media, content, redirects'; end if;
 insert into public.landshop_staff_invitations(email,full_name,role,permissions,studio_scope,note,token_hash,expires_at,invited_by)
 values(v_email,nullif(btrim(coalesce(p_full_name,'')),''),p_role,(select array_agg(distinct x order by x) from unnest(p_permissions) x),coalesce(p_studio_scope,'{}'),nullif(btrim(coalesce(p_note,'')),''),
  encode(extensions.digest(v_token,'sha256'),'hex'),now()+make_interval(days=>p_days),me) returning * into v;
 perform landshop_internal.staff_invite_message(v,v_token);
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'staff.invited',jsonb_build_object('invitation_id',v.id,'email',v_email,'role',p_role,'permissions',v.permissions,'expires_at',v.expires_at));
 return jsonb_build_object('id',v.id,'url','https://app.landshopnigeria.com/staff/invite?token='||v_token,'expires_at',v.expires_at);
end $$;
revoke all on function public.landshop_admin_invite_staff(text,text,text,text[],text,integer,text[]) from public,anon;
grant execute on function public.landshop_admin_invite_staff(text,text,text,text[],text,integer,text[]) to authenticated;

create or replace function public.landshop_admin_revoke_staff_invite(p_id uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(me,'staff.invite') then raise exception 'Permission required: staff.invite' using errcode='42501'; end if;
 update public.landshop_staff_invitations set status='revoked',revoked_by=me,revoked_at=now(),revoke_reason=left(btrim(coalesce(p_reason,'')),500)
 where id=p_id and status='pending';
 if not found then raise exception 'Only a pending invitation can be cancelled'; end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'staff.invitation_revoked',jsonb_build_object('invitation_id',p_id,'reason',p_reason));
 return true;
end $$;
revoke all on function public.landshop_admin_revoke_staff_invite(uuid,text) from public,anon;
grant execute on function public.landshop_admin_revoke_staff_invite(uuid,text) to authenticated;

-- Change an accepted staff member's personal access (adds/removes individual permissions).
create or replace function public.landshop_admin_set_staff_access(p_user uuid,p_permissions text[],p_reason text)
returns integer language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_owner boolean; v_bad text; n integer;
begin
 if not public.landshop_has_permission(me,'staff.invite') then raise exception 'Permission required: staff.invite' using errcode='42501'; end if;
 if p_user=me then raise exception 'You cannot change your own access'; end if;
 if length(btrim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'Give a short reason'; end if;
 if public.landshop_is_management(p_user) then raise exception 'Management access is managed by the owner under Staff & roles'; end if;
 v_owner:=exists(select 1 from public.organization_members m join public.organizations o on o.id=m.organization_id where m.user_id=me and m.role='owner' and m.status='active' and o.kind='landshop');
 select string_agg(x,', ') into v_bad from unnest(coalesce(p_permissions,'{}')) x where not exists(select 1 from public.landshop_permissions p where p.key=x) or (not v_owner and not public.landshop_has_permission(me,x));
 if v_bad is not null then raise exception 'You cannot grant: %',v_bad; end if;
 delete from public.landshop_user_permissions where user_id=p_user and granted and permission<>all(coalesce(p_permissions,'{}'));
 insert into public.landshop_user_permissions(user_id,permission,granted,reason,granted_by)
 select p_user,x,true,btrim(p_reason),me from unnest(coalesce(p_permissions,'{}')) x
 on conflict(user_id,permission) do update set granted=true,reason=excluded.reason,granted_by=me,expires_at=null,created_at=now();
 get diagnostics n=row_count;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'staff.access_changed',jsonb_build_object('user_id',p_user,'permissions',p_permissions,'reason',btrim(p_reason)));
 return n;
end $$;
revoke all on function public.landshop_admin_set_staff_access(uuid,text[],text) from public,anon;
grant execute on function public.landshop_admin_set_staff_access(uuid,text[],text) to authenticated;

-- Delegated team list: members with personal access, for the staff page.
create or replace function public.landshop_admin_delegated_staff()
returns table(user_id uuid,full_name text,email text,role text,status text,permissions text[],last_sign_in timestamptz)
language sql stable security definer set search_path='' as $$
 select m.user_id,coalesce(p.full_name,s.username,'Team member'),u.email,m.role,m.status,
  coalesce((select array_agg(g.permission order by g.permission) from public.landshop_user_permissions g where g.user_id=m.user_id and g.granted and (g.expires_at is null or g.expires_at>now())),'{}'),
  u.last_sign_in_at
 from public.organization_members m join public.organizations o on o.id=m.organization_id and o.kind='landshop'
 join auth.users u on u.id=m.user_id left join public.profiles p on p.id=m.user_id left join public.landshop_staff_profiles s on s.user_id=m.user_id
 where public.landshop_has_permission((select auth.uid()),'staff.invite') and m.status in ('active','suspended')
 order by m.created_at desc
$$;
revoke all on function public.landshop_admin_delegated_staff() from public,anon;
grant execute on function public.landshop_admin_delegated_staff() to authenticated;

-- Public preview for the invitation page (no personal data beyond a masked email).
create or replace function public.landshop_staff_invite_preview(p_token text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('email',regexp_replace(i.email,'^(.).*(@.*)$','\1***\2'),'full_name',i.full_name,'role',initcap(replace(i.role,'_',' ')),
  'access',(select coalesce(jsonb_agg(p.label order by p.label),'[]'::jsonb) from public.landshop_permissions p where p.key=any(i.permissions)),
  'inviter',split_part(coalesce((select full_name from public.profiles where id=i.invited_by),'Landshop'),' ',1),
  'status',case when i.status='pending' and i.expires_at<now() then 'expired' else i.status end,'expires_at',i.expires_at)
 from public.landshop_staff_invitations i
 where p_token ~ '^[0-9a-f]{48}$' and i.token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
$$;
revoke all on function public.landshop_staff_invite_preview(text) from public;
grant execute on function public.landshop_staff_invite_preview(text) to anon,authenticated;

create or replace function public.landshop_accept_staff_invite(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); u auth.users; v public.landshop_staff_invitations; v_org uuid; v_existing text;
begin
 if me is null then raise exception 'Sign in with the invited email address first'; end if;
 if p_token !~ '^[0-9a-f]{48}$' then raise exception 'This invitation link is not valid'; end if;
 select * into v from public.landshop_staff_invitations where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') for update;
 if not found then raise exception 'This invitation link is not valid'; end if;
 if v.status<>'pending' then raise exception 'This invitation was already %',case v.status when 'accepted' then 'used' else 'cancelled' end; end if;
 if v.expires_at<now() then raise exception 'This invitation has expired. Ask Landshop for a new link.'; end if;
 select * into u from auth.users where id=me;
 if lower(u.email)<>v.email then raise exception 'This invitation is for a different email address. Sign in with the invited email.'; end if;
 if u.email_confirmed_at is null then raise exception 'Confirm your email address first, then open the link again'; end if;
 if exists(select 1 from public.landshop_account_controls c where c.user_id=me and c.state<>'active') then raise exception 'This account is not active'; end if;
 select id into v_org from public.organizations where kind='landshop' order by created_at limit 1;
 select role into v_existing from public.organization_members where organization_id=v_org and user_id=me;
 if v_existing is null then
  insert into public.organization_members(organization_id,user_id,role,status,invited_by) values(v_org,me,v.role,'active',v.invited_by);
 elsif v_existing not in ('owner','ceo','founder','admin','technology_officer','technology_consultant') then
  update public.organization_members set status='active',role=v.role,invited_by=v.invited_by where organization_id=v_org and user_id=me;
 end if;
 insert into public.landshop_user_permissions(user_id,permission,granted,reason,granted_by)
 select me,x,true,'Staff invitation '||left(v.id::text,8),v.invited_by from unnest(v.permissions) x
 on conflict(user_id,permission) do update set granted=true,reason=excluded.reason,granted_by=excluded.granted_by,expires_at=null,created_at=now();
 -- Visual Studio grants (studio_grants, Visual Studio migration 20261217140000) keep their page scope.
 -- Called dynamically so this migration does not depend on that one being applied.
 if to_regprocedure('public.studio_grant_internal(uuid,text,boolean,text[],uuid)') is not null then
  if 'studio.edit'=any(v.permissions) then execute 'select public.studio_grant_internal($1,$2,true,$3,$4)' using me,'studio.edit',v.studio_scope,v.invited_by; end if;
  if 'studio.publish'=any(v.permissions) then execute 'select public.studio_grant_internal($1,$2,true,$3,$4)' using me,'studio.publish',v.studio_scope,v.invited_by; end if;
 end if;
 update public.landshop_staff_invitations set status='accepted',accepted_by=me,accepted_at=now() where id=v.id;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'staff.invitation_accepted',jsonb_build_object('invitation_id',v.id,'role',v.role,'permissions',v.permissions));
 return jsonb_build_object('role',v.role,'home',coalesce((select r.prefix from public.landshop_admin_routes r where r.permission=any(v.permissions) order by length(r.prefix) limit 1),'/staff'));
end $$;
revoke all on function public.landshop_accept_staff_invite(text) from public,anon;
grant execute on function public.landshop_accept_staff_invite(text) to authenticated;
