-- Owners can change what a role can do for everyone (Team > Permissions), instead of asking the
-- technology team. Every change is audited with a reason. The owner role itself is not editable
-- (owners hold every permission), and nobody can change the role they hold themselves.
create or replace function public.landshop_admin_set_role_permission(p_role text,p_permission text,p_granted boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(v_actor,'settings.permissions') then raise exception 'Permission required: settings.permissions' using errcode='42501'; end if;
 if not exists(select 1 from public.organization_members m join public.organizations o on o.id=m.organization_id
   where m.user_id=v_actor and m.role='owner' and m.status='active' and o.kind='landshop') then
  raise exception 'Only an owner can change a role for everyone' using errcode='42501'; end if;
 if p_role is null or p_role !~ '^[a-z][a-z_]{1,40}$' then raise exception 'Unknown role'; end if;
 if p_role='owner' then raise exception 'Owners always hold every permission'; end if;
 if not exists(select 1 from public.landshop_permissions where key=p_permission) then raise exception 'Unknown permission'; end if;
 if length(btrim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'A reason of 5 to 500 characters is required'; end if;
 if p_granted then
  insert into public.landshop_role_permissions(role,permission) values(p_role,p_permission) on conflict do nothing;
 else
  delete from public.landshop_role_permissions where role=p_role and permission=p_permission;
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(v_actor,'role_permission.changed',
  jsonb_build_object('role',p_role,'permission',p_permission,'granted',p_granted,'reason',btrim(p_reason)));
 return true;
end $$;
revoke all on function public.landshop_admin_set_role_permission(text,text,boolean,text) from public,anon;
grant execute on function public.landshop_admin_set_role_permission(text,text,boolean,text) to authenticated;

-- Everyone in the Landshop team (name, email, role) for the Permissions page's person picker.
-- The old picker reused the application-reviewer list, so most staff were missing and names showed as "Team member".
create or replace function public.landshop_admin_team_directory()
returns table(user_id uuid,full_name text,email text,role text)
language sql stable security definer set search_path='' as $$
 select m.user_id,coalesce(nullif(btrim(p.full_name),''),s.username,split_part(u.email,'@',1)),u.email::text,m.role
 from public.organization_members m
 join public.organizations o on o.id=m.organization_id and o.kind='landshop'
 join auth.users u on u.id=m.user_id
 left join public.profiles p on p.id=m.user_id
 left join public.landshop_staff_profiles s on s.user_id=m.user_id
 where m.status='active'
  and (public.landshop_has_permission((select auth.uid()),'settings.permissions') or public.landshop_has_permission((select auth.uid()),'staff.invite'))
 order by 2
$$;
revoke all on function public.landshop_admin_team_directory() from public,anon;
grant execute on function public.landshop_admin_team_directory() to authenticated;
