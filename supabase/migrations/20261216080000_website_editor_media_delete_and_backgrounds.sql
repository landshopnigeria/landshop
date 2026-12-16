-- Owner approval 16 Dec 2026 (round 4 decision card): the website editor may delete photos
-- from its media library and change section background images. Apply only after the owner
-- approves the round 4 preview.

-- 1. Management staff may delete photos in the public website media bucket.
drop policy if exists website_photos_delete on storage.objects;
create policy website_photos_delete on storage.objects for delete to authenticated using(
 bucket_id='landshop-website-public' and (select public.landshop_is_management(auth.uid())));

-- 2. Style edits may set background-image, but only to a Landshop-hosted image.
create or replace function public.landshop_valid_page_style(p_text text) returns boolean language plpgsql immutable set search_path='' as $$
declare j jsonb; section record; prop record;
begin
 j:=p_text::jsonb;if jsonb_typeof(j)<>'object' or octet_length(p_text)>6000 then return false;end if;
 for section in select * from jsonb_each(j) loop
  if section.key not in ('base','tablet','mobile') or jsonb_typeof(section.value)<>'object' then return false;end if;
  for prop in select * from jsonb_each_text(section.value) loop
   if prop.key='background-image' then
    if length(prop.value)>300 or prop.value !~ '^url\((https://(www\.)?landshopnigeria\.com|https://iwkfagzkogzidrbbezds\.supabase\.co/storage/v1/object/public/landshop-website-public)?/[A-Za-z0-9._/-]+\)$' then return false;end if;
   elsif prop.key not in ('color','background-color','font-size','font-weight','font-family','line-height','text-align','padding','margin','gap','border-radius','display','grid-template-columns','flex-direction','align-items','justify-content','width','max-width','min-height','order') or length(prop.value)>160 or prop.value !~ '^[#a-zA-Z0-9.% ,()_-]+$' then return false;end if;
  end loop;end loop;return true;
exception when others then return false;
end $$;
revoke all on function public.landshop_valid_page_style(text) from public;
grant execute on function public.landshop_valid_page_style(text) to anon,authenticated;
