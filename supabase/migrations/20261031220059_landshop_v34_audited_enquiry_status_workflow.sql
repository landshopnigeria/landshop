-- Reconciled 2026-12-17 from live supabase_migrations.schema_migrations (applied live, file was missing from repo).
-- Content copied verbatim from the live record. Do not edit; live already ran it.

create or replace function public.landshop_management_enquiry_action(
 p_enquiry uuid,p_status text,p_note text default ''
) returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_old public.contact_enquiries%rowtype;
begin
 if v_actor is null or not public.landshop_is_management(v_actor) then raise exception 'Verified Landshop management required';end if;
 if p_status not in ('assigned','in_progress','resolved','closed') then raise exception 'Invalid enquiry status';end if;
 if length(btrim(coalesce(p_note,''))) not between 10 and 1000 then raise exception 'A status note of 10 to 1000 characters is required';end if;
 select * into v_old from public.contact_enquiries where id=p_enquiry for update;
 if not found then raise exception 'Enquiry not found';end if;
 if v_old.status='closed' then raise exception 'Closed enquiries cannot be changed';end if;
 if v_old.status=p_status then raise exception 'Status is already set';end if;
 if p_status='assigned' and v_old.status not in ('new','assigned') then raise exception 'Enquiry cannot return to assigned';end if;
 if p_status='in_progress' and v_old.status not in ('new','assigned','in_progress') then raise exception 'Enquiry cannot return to in progress';end if;
 if p_status='resolved' and v_old.status not in ('new','assigned','in_progress') then raise exception 'Only open enquiries can be resolved';end if;
 if p_status='closed' and v_old.status<>'resolved' then raise exception 'Resolve the enquiry before closing';end if;
 update public.contact_enquiries set status=p_status,assigned_to=coalesce(assigned_to,v_actor),updated_at=now() where id=p_enquiry;
 insert into public.audit_events(actor_id,event_type,metadata) values(
 v_actor,'customer.enquiry_status_updated',
 jsonb_build_object('enquiry_id',p_enquiry,'from',v_old.status,'to',p_status,'note',btrim(p_note)));
 return true;
end $$;
revoke all on function public.landshop_management_enquiry_action(uuid,text,text) from public,anon;
grant execute on function public.landshop_management_enquiry_action(uuid,text,text) to authenticated;
