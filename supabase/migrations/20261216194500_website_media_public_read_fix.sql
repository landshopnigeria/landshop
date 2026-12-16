-- Fix for 20261216103000: visitors (anon) may not run landshop_is_management, so the public read
-- policy must not call it. Managers still see hidden items through site_media_manage.
drop policy if exists site_media_public_read on public.landshop_site_media_items;
create policy site_media_public_read on public.landshop_site_media_items for select to anon,authenticated using (active);
