-- Owner request 17 Dec 2026: forms must not accept fake details such as "dadadada", "DGF",
-- "cvsvf", keyboard mash, throwaway inboxes or impossible phone numbers.
-- The website API checks first (packages/shared/identity-check.ts, plus a mailbox lookup and
-- optional one-time codes). This migration mirrors the same rules in the database so that a
-- client which skips the website API is still checked, and records every assessment so staff
-- can see what looked suspicious. Additive only: no existing column, policy or function body
-- is changed. Account sign-ups and applications are flagged, never blocked, so a false positive
-- can never break sign-in.

-- 1. Throwaway inbox domains (staff can add more).
create table if not exists public.landshop_disposable_email_domains(
 domain text primary key check (domain=lower(domain) and domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
 created_at timestamptz not null default now()
);
alter table public.landshop_disposable_email_domains enable row level security;
drop policy if exists disposable_domains_management on public.landshop_disposable_email_domains;
create policy disposable_domains_management on public.landshop_disposable_email_domains for all to authenticated
 using ((select public.landshop_is_management((select auth.uid())))) with check ((select public.landshop_is_management((select auth.uid()))));
insert into public.landshop_disposable_email_domains(domain) select unnest(array[
 'mailinator.com','guerrillamail.com','guerrillamail.net','guerrillamail.org','sharklasers.com','grr.la','10minutemail.com','10minutemail.net',
 'temp-mail.org','temp-mail.io','tempmail.com','tempmail.net','tempmail.dev','tempmailo.com','tempr.email','tmpmail.org','tmpmail.net',
 'throwawaymail.com','yopmail.com','yopmail.fr','yopmail.net','trashmail.com','trashmail.de','trashmail.net','getnada.com','nada.email',
 'dispostable.com','maildrop.cc','mailnesia.com','mintemail.com','mohmal.com','emailondeck.com','fakeinbox.com','fakemail.net','spamgourmet.com',
 'mailcatch.com','moakt.com','burnermail.io','mytemp.email','tempinbox.com','emailfake.com','email-fake.com','fakemailgenerator.com',
 'inboxkitten.com','mailpoof.com','spambox.us','discard.email','33mail.com','mailsac.com','harakirimail.com','0815.ru','byom.de','cuvox.de',
 'dayrep.com','einrot.com','fleckens.hu','gustr.com','jourrapide.com','rhyta.com','superrito.com','teleworm.us','armyspy.com','tempail.com',
 'mail.tm','mail.gw','emltmp.com','minuteinbox.com','zetmail.com','spam4.me','wegwerfmail.de','kurzepost.de','trbvm.com','mailforspam.com',
 'jetable.org','mailexpire.com','crazymailing.com','smailpro.com','tmail.ws','example.com','example.org','example.net','test.com','test.ng',
 'domain.com','invalid.com']) on conflict do nothing;

-- 2. One assessment per submission.
create table if not exists public.landshop_submission_checks(
 id uuid primary key default gen_random_uuid(),
 source text not null check (source in ('account','application','enquiry','inspection','newsletter','support')),
 source_id uuid not null,
 verdict text not null check (verdict in ('ok','review','block')),
 flags text[] not null default '{}',
 server_summary jsonb,
 review_decision text check (review_decision in ('genuine','fake')),
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(source,source_id)
);
create index if not exists submission_checks_queue on public.landshop_submission_checks(verdict,created_at desc) where verdict<>'ok';
alter table public.landshop_submission_checks enable row level security;
drop policy if exists submission_checks_management_read on public.landshop_submission_checks;
create policy submission_checks_management_read on public.landshop_submission_checks for select to authenticated
 using ((select public.landshop_is_management((select auth.uid()))));
revoke insert,update,delete on public.landshop_submission_checks from anon,authenticated;

-- 3. The rules (mirror of packages/shared/identity-check.ts). Returns {verdict, flags[]}.
create or replace function landshop_internal.landshop_unaccent_letters(p text)
returns text language sql immutable set search_path='' as $$
 select regexp_replace(lower(translate(coalesce(p,''),
  'ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëẹẸÌÍÎÏìíîïịỊÒÓÔÕÖòóôõöọỌùúûüÙÚÛÜụỤṣṢñÑçÇ',
  'AAAAAAaaaaaaEEEEeeeeeeIIIIiiiiiiOOOOOoooooooUUUUuuuuuuuuuuSsNnCc')),'[^a-z]','','g')
$$;

create or replace function landshop_internal.landshop_is_repeating(p text)
returns boolean language plpgsql immutable set search_path='' as $$
declare w text:=landshop_internal.landshop_unaccent_letters(p); s int;
begin
 if length(w)<4 then return false; end if;
 for s in 1..3 loop
  if length(w)>=s*3 and left(repeat(left(w,s),length(w)/s+1),length(w))=w then return true; end if;
 end loop;
 return false;
end;$$;

create or replace function landshop_internal.landshop_has_keyboard_run(p text,p_run int default 4)
returns boolean language plpgsql immutable set search_path='' as $$
declare w text:=landshop_internal.landshop_unaccent_letters(p); r text; i int; part text;
 rows text[]:=array['qwertyuiop','asdfghjkl','zxcvbnm','abcdefghijklmnopqrstuvwxyz'];
begin
 if length(w)<p_run then return false; end if;
 foreach r in array rows loop
  for i in 1..length(w)-p_run+1 loop
   part:=substr(w,i,p_run);
   if strpos(r,part)>0 or strpos(reverse(r),part)>0 then return true; end if;
  end loop;
 end loop;
 return false;
end;$$;

create or replace function landshop_internal.landshop_is_gibberish_token(p text)
returns boolean language plpgsql immutable set search_path='' as $$
declare w text:=landshop_internal.landshop_unaccent_letters(p); n int; uniq int; vowels int; top int;
begin
 n:=length(w);
 if n<8 then return false; end if;
 if landshop_internal.landshop_is_repeating(w) then return true; end if;
 select count(distinct c) into uniq from regexp_split_to_table(w,'') c;
 if n>=12 and uniq<=6 then return true; end if;
 vowels:=n-length(regexp_replace(w,'[aeiouy]','','g'));
 if n>=10 and vowels::numeric/n<0.15 then return true; end if;
 if n>=15 then
  select max(cnt) into top from (select count(*) cnt from generate_series(1,n-2) i group by substr(w,i,3)) t;
  if top>=4 or (n>=20 and top>=3) then return true; end if;
 end if;
 return landshop_internal.landshop_has_keyboard_run(w,5);
end;$$;

create or replace function landshop_internal.landshop_identity_assess(p_name text,p_email text,p_phone text,p_message text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 flags text[]:='{}'; blocks text[]:='{}';
 v_name text:=btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
 v_email text:=lower(btrim(coalesce(p_email,'')));
 v_local text; v_domain text; part text; w text; long_parts int:=0; good_parts int:=0;
 v_phone text; v_national text; v_sub text; tok text; junk_letters int:=0; all_letters int:=0; junk_long boolean:=false;
begin
 -- Name
 if p_name is not null then
  if length(v_name)<4 or length(v_name)>120 then blocks:=blocks||'name_length'::text;
  elsif v_name !~ '^[[:alpha:]][[:alpha:]''’. -]*$' then blocks:=blocks||'name_characters'::text;
  elsif regexp_replace(lower(v_name),'[^a-z ]','','g') = any(array['test','tester','testing','fake','asdf','qwerty','abc','abcd','xyz','name','full name','user','admin','none','null','undefined','na','n a','nil','anonymous','john doe','jane doe','foo bar','sample','demo','example','no name','unknown','test test','test user']) then blocks:=blocks||'name_placeholder'::text;
  else
   foreach part in array string_to_array(v_name,' ') loop
    w:=landshop_internal.landshop_unaccent_letters(part);
    if length(w)>=2 then good_parts:=good_parts+1; end if;
    if length(w)>=3 then long_parts:=long_parts+1; end if;
    if length(w)<2 then continue; end if;
    if w ~ '(.)\1\1' then blocks:=blocks||'name_repeated_letters'::text;
    elsif length(w)>=3 and w !~ '[aeiouy]' then blocks:=blocks||'name_no_vowels'::text;
    elsif landshop_internal.landshop_is_repeating(w) then blocks:=blocks||'name_pattern'::text;
    elsif landshop_internal.landshop_has_keyboard_run(w) then blocks:=blocks||'name_keyboard'::text;
    elsif w ~ '[b-df-hj-np-tv-xz]{5}' then blocks:=blocks||'name_consonants'::text;
    elsif length(w)>=6 and (select count(distinct c) from regexp_split_to_table(w,'') c)::numeric/length(w)<0.34 then blocks:=blocks||'name_low_variety'::text;
    end if;
   end loop;
   if good_parts<2 then blocks:=blocks||'name_single'::text;
   elsif long_parts<1 or landshop_internal.landshop_is_repeating(replace(v_name,' ','')) then blocks:=blocks||'name_short'::text; end if;
   if cardinality(blocks)=0 and lower(v_name) ~ '\m(ltd|limited|plc|inc|llc|ventures|enterprises?|group|services|solutions|resources|tech|technologies|global|company|agency|consulting|properties|realty|investments?|holdings|international|team|hr|support|admin|office|department)\M' then flags:=flags||'name_company'::text; end if;
   if cardinality(blocks)=0 and landshop_internal.landshop_unaccent_letters(split_part(v_name,' ',1))=landshop_internal.landshop_unaccent_letters(regexp_replace(v_name,'^.* ','')) then flags:=flags||'name_same_parts'::text; end if;
  end if;
 end if;
 -- Email
 if p_email is not null then
  v_local:=split_part(v_email,'@',1); v_domain:=split_part(v_email,'@',2);
  if v_email !~ '^[a-z0-9]([a-z0-9._%+''-]*[a-z0-9])?@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' or length(v_email)>254 or v_email like '%..%' then blocks:=blocks||'email_syntax'::text;
  elsif v_domain = any(array['gmial.com','gmai.com','gmal.com','gamil.com','gmail.co','gmail.con','gmail.cm','gmail.om','gmaill.com','gnail.com','gmail.cpm','gmail.comm','gmail.ng','yaho.com','yahoo.con','yahoo.co','yahooo.com','yhoo.com','yaoo.com','hotmal.com','hotmail.con','hotmial.com','hotmail.co','outlok.com','outlook.con','outlook.co','iclod.com','icloud.con','icoud.com']) then blocks:=blocks||'email_typo'::text;
  elsif exists(select 1 from public.landshop_disposable_email_domains d where d.domain=v_domain or v_domain like '%.'||d.domain) then blocks:=blocks||'email_disposable'::text;
  elsif regexp_replace(v_local,'[0-9]+$','') = any(array['test','testing','noreply','no-reply','donotreply','do-not-reply','fake','none','null','asdf','qwerty','abc','xyz','example','sample','spam']) then blocks:=blocks||'email_placeholder'::text;
  else
   w:=regexp_replace(split_part(v_local,'+',1),'[._-]','','g');
   if landshop_internal.landshop_is_repeating(w) or (length(w)>=5 and w ~ '(.)\1{3}') then blocks:=blocks||'email_pattern'::text;
   elsif landshop_internal.landshop_is_gibberish_token(regexp_replace(w,'[0-9]','','g')) then flags:=flags||'email_gibberish'::text; end if;
  end if;
 end if;
 -- Phone (optional on some forms: empty is allowed here; the form decides if it is required)
 if nullif(btrim(coalesce(p_phone,'')),'') is not null then
  if p_phone ~ '[A-Za-z]' then blocks:=blocks||'phone_characters'::text;
  else
   v_phone:=regexp_replace(p_phone,'[^0-9+]','','g');
   if v_phone like '00%' then v_phone:='+'||substr(v_phone,3); end if;
   if v_phone ~ '^0[0-9]{10}$' then v_phone:='+234'||substr(v_phone,2);
   elsif v_phone ~ '^234[0-9]{10}$' then v_phone:='+'||v_phone;
   elsif v_phone ~ '^\+2340[0-9]{10}$' then v_phone:='+234'||substr(v_phone,6);
   elsif v_phone ~ '^[789][0-9]{9}$' then v_phone:='+234'||v_phone; end if;
   v_sub:=right(regexp_replace(v_phone,'\D','','g'),7);
   if v_phone like '+234%' then
    v_national:=substr(v_phone,5);
    if length(v_national)=10 then
     if left(v_national,3) !~ '^(70[1-9]|80[2-9]|81[0-9]|90[1-9]|91[0-9])$' then blocks:=blocks||'phone_prefix'::text; end if;
    elsif length(v_national) between 7 and 9 and v_national ~ '^[1-9]' then flags:=flags||'phone_landline'::text;
    else blocks:=blocks||'phone_length'::text; end if;
   elsif v_phone like '+%' then
    if length(v_phone)-1 not between 8 and 15 then blocks:=blocks||'phone_length'::text; else flags:=flags||'phone_international'::text; end if;
   else blocks:=blocks||'phone_format'::text; end if;
   if not (blocks && array['phone_prefix','phone_length','phone_format']) and
    (v_sub ~ '^(\d)\1+$' or strpos('0123456789012',v_sub)>0 or strpos('9876543210987',v_sub)>0 or v_sub ~ '^(\d\d)\1+\d?$') then blocks:=blocks||'phone_fake'::text; end if;
  end if;
 end if;
 -- Free text
 if p_message is not null then
  foreach tok in array regexp_split_to_array(p_message,'[^[:alpha:]]+') loop
   if tok='' then continue; end if;
   all_letters:=all_letters+length(tok);
   if landshop_internal.landshop_is_gibberish_token(tok) then
    junk_letters:=junk_letters+length(tok);
    if length(tok)>=15 then junk_long:=true; end if;
   end if;
  end loop;
  if junk_long or (all_letters>0 and junk_letters>=12 and junk_letters::numeric/all_letters>0.3) then blocks:=blocks||'message_gibberish'::text;
  elsif junk_letters>0 then flags:=flags||'message_partly_gibberish'::text; end if;
 end if;
 return jsonb_build_object('verdict',case when cardinality(blocks)>0 then 'block' when cardinality(flags)>0 then 'review' else 'ok' end,
  'flags',coalesce((select jsonb_agg(f order by o) from (select f,min(o) o from unnest(blocks||flags) with ordinality t(f,o) group by f) d),'[]'::jsonb));
end;$$;
revoke all on function landshop_internal.landshop_identity_assess(text,text,text,text) from public,anon,authenticated;

-- 4. Record (and for public forms, refuse) on insert.
create or replace function landshop_internal.landshop_submission_check_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 v_source text:=tg_argv[0];
 v_enforce boolean:=coalesce(tg_argv[1],'false')='true';
 v_name text; v_email text; v_phone text; v_message text; v_result jsonb; v_flags text[];
begin
 if v_source='enquiry' then v_name:=new.full_name; v_email:=new.email; v_phone:=new.phone; v_message:=new.message;
 elsif v_source='inspection' then v_name:=new.full_name; v_email:=new.email; v_phone:=new.phone; v_message:=new.message;
 elsif v_source='newsletter' then v_email:=new.email;
 elsif v_source='account' then
  v_name:=nullif(new.full_name,''); v_phone:=new.phone;
  select u.email::text into v_email from auth.users u where u.id=new.id;
 elsif v_source='application' then
  if new.status is distinct from 'submitted' or (tg_op='UPDATE' and old.status='submitted') then return new; end if;
  v_name:=coalesce(new.answers->>'full_name',new.answers->>'fullName',nullif(btrim(coalesce(new.answers->>'first_name','')||' '||coalesce(new.answers->>'surname',new.answers->>'last_name','')),''));
  v_email:=coalesce(new.answers->>'email',new.answers->>'email_address');
  v_phone:=coalesce(new.answers->>'phone',new.answers->>'phone_number',new.answers->>'mobile');
 elsif v_source='support' then v_message:=coalesce(new.subject,'')||' '||coalesce(new.description,'');
 end if;
 v_result:=landshop_internal.landshop_identity_assess(v_name,v_email,v_phone,v_message);
 select coalesce(array_agg(x),'{}') into v_flags from jsonb_array_elements_text(v_result->'flags') x;
 if v_enforce and v_result->>'verdict'='block' then
  raise exception 'Please check your details: %', array_to_string(v_flags,', ') using errcode='22023', hint='landshop_identity_check';
 end if;
 insert into public.landshop_submission_checks(source,source_id,verdict,flags)
 values (v_source,new.id,v_result->>'verdict',v_flags)
 on conflict (source,source_id) do update set verdict=excluded.verdict,flags=excluded.flags,updated_at=now();
 return new;
exception when sqlstate '22023' then
  if v_enforce then raise; end if;
  return new;
 when others then
  -- A failure in the checker must never stop a customer from signing up or applying.
  return new;
end;$$;

drop trigger if exists landshop_identity_check on public.contact_enquiries;
create trigger landshop_identity_check after insert on public.contact_enquiries
 for each row execute function landshop_internal.landshop_submission_check_trigger('enquiry','true');
drop trigger if exists landshop_identity_check on public.property_inspection_requests;
create trigger landshop_identity_check after insert on public.property_inspection_requests
 for each row execute function landshop_internal.landshop_submission_check_trigger('inspection','true');
drop trigger if exists landshop_identity_check on public.landshop_newsletter_subscribers;
create trigger landshop_identity_check after insert on public.landshop_newsletter_subscribers
 for each row execute function landshop_internal.landshop_submission_check_trigger('newsletter','true');
drop trigger if exists landshop_identity_check on public.profiles;
create trigger landshop_identity_check after insert or update of full_name,phone on public.profiles
 for each row execute function landshop_internal.landshop_submission_check_trigger('account','false');
drop trigger if exists landshop_identity_check on public.applications;
create trigger landshop_identity_check after insert or update of status on public.applications
 for each row execute function landshop_internal.landshop_submission_check_trigger('application','false');
drop trigger if exists landshop_identity_check on public.support_tickets;
create trigger landshop_identity_check after insert on public.support_tickets
 for each row execute function landshop_internal.landshop_submission_check_trigger('support','false');

-- 5. The website API attaches its fuller result (mailbox lookup, one-time-code proof) right
-- after saving. Only within 10 minutes of the row being created, and only once.
create or replace function public.landshop_attach_submission_check(p_source text,p_id uuid,p_summary jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_source not in ('enquiry','inspection','newsletter') or p_summary is null or length(p_summary::text)>2000 then return false; end if;
 update public.landshop_submission_checks c
  set server_summary=jsonb_build_object('verdict',p_summary->>'verdict','flags',coalesce(p_summary->'flags','[]'::jsonb),
       'email_verified',coalesce((p_summary->>'email_verified')::boolean,false),'phone_verified',coalesce((p_summary->>'phone_verified')::boolean,false),'checked_at',now()),
      verdict=case when c.verdict='ok' and p_summary->>'verdict'='review' then 'review' else c.verdict end,
      flags=(select coalesce(array_agg(distinct f),'{}') from unnest(c.flags||coalesce((select array_agg(x) from jsonb_array_elements_text(p_summary->'flags') x where x ~ '^[a-z_]{3,40}$'),'{}')) f),
      updated_at=now()
  where c.source=p_source and c.source_id=p_id and c.server_summary is null and c.created_at>now()-interval '10 minutes';
 return found;
exception when others then return false;
end;$$;
revoke all on function public.landshop_attach_submission_check(text,uuid,jsonb) from public;
grant execute on function public.landshop_attach_submission_check(text,uuid,jsonb) to anon,authenticated;

-- 6. Staff review.
create or replace function public.landshop_admin_submission_review(p_check uuid,p_decision text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.landshop_is_management((select auth.uid())) then raise exception 'Management access required' using errcode='42501'; end if;
 if p_decision is not null and p_decision not in ('genuine','fake') then raise exception 'Unknown decision' using errcode='22023'; end if;
 update public.landshop_submission_checks set review_decision=p_decision,reviewed_by=case when p_decision is null then null else (select auth.uid()) end,
  reviewed_at=case when p_decision is null then null else now() end,updated_at=now() where id=p_check;
 if not found then raise exception 'Check not found' using errcode='P0002'; end if;
end;$$;
revoke all on function public.landshop_admin_submission_review(uuid,text) from public,anon;
grant execute on function public.landshop_admin_submission_review(uuid,text) to authenticated;

-- 7. Assess what is already stored (flags only, nothing is deleted or blocked).
insert into public.landshop_submission_checks(source,source_id,verdict,flags)
select 'enquiry',q.id,a->>'verdict',array(select jsonb_array_elements_text(a->'flags'))
 from public.contact_enquiries q, lateral landshop_internal.landshop_identity_assess(q.full_name,q.email,q.phone,q.message) a
on conflict do nothing;
insert into public.landshop_submission_checks(source,source_id,verdict,flags)
select 'inspection',r.id,a->>'verdict',array(select jsonb_array_elements_text(a->'flags'))
 from public.property_inspection_requests r, lateral landshop_internal.landshop_identity_assess(r.full_name,r.email,r.phone,r.message) a
on conflict do nothing;
insert into public.landshop_submission_checks(source,source_id,verdict,flags)
select 'newsletter',n.id,a->>'verdict',array(select jsonb_array_elements_text(a->'flags'))
 from public.landshop_newsletter_subscribers n, lateral landshop_internal.landshop_identity_assess(null,n.email,null,null) a
on conflict do nothing;
insert into public.landshop_submission_checks(source,source_id,verdict,flags)
select 'account',p.id,a->>'verdict',array(select jsonb_array_elements_text(a->'flags'))
 from public.profiles p left join auth.users u on u.id=p.id,
 lateral landshop_internal.landshop_identity_assess(nullif(p.full_name,''),u.email::text,p.phone,null) a
on conflict do nothing;
