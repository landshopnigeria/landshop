-- Owner request (16 Dec 2026, round 2): the website editor may style everything visual.
-- Mirrors safeStyleValue/parsePageStyle in packages/shared/content-model.ts:
--  * states: base, tablet, mobile, hover, active
--  * gradients (linear/radial/conic) in background or background-image; images only from Landshop hosts
--  * borders, shadows, radius, opacity, transform, filter, transitions
--  * animations only from the preset list (keyframes are emitted by the website, never stored)
-- No url(), expression(), attr(), env(), @ or backslashes anywhere. Size cap 8000 bytes.
create or replace function public.landshop_valid_page_style(p_text text) returns boolean language plpgsql immutable set search_path='' as $$
declare j jsonb; section record; prop record; t text[]; w text; part text;
 grad constant text := '^(((repeating-)?(linear|radial|conic)-gradient\([-#a-zA-Z0-9.% ,()]+\))\s*,?\s*)+$';
 motion constant text := '^([0-9]{1,2}(\.[0-9]{1,3})?m?s|infinite|[0-9]{1,2}|linear|ease|ease-in|ease-out|ease-in-out|both|forwards|backwards|none|normal|reverse|alternate|alternate-reverse|running|paused)$';
 trans constant text := '^(all|color|background|background-color|background-position|border-color|box-shadow|opacity|transform|filter|width|height|[0-9]{1,2}(\.[0-9]{1,3})?m?s|linear|ease|ease-in|ease-out|ease-in-out)$';
begin
 if octet_length(p_text)>8000 then return false;end if;
 j:=p_text::jsonb;if jsonb_typeof(j)<>'object' then return false;end if;
 for section in select * from jsonb_each(j) loop
  if section.key not in ('base','tablet','mobile','hover','active') or jsonb_typeof(section.value)<>'object' then return false;end if;
  for prop in select * from jsonb_each_text(section.value) loop
   if prop.key='background-image' then
    if not ((length(prop.value)<=300 and prop.value ~ '^url\((https://(www\.)?landshopnigeria\.com|https://iwkfagzkogzidrbbezds\.supabase\.co/storage/v1/object/public/landshop-website-public)?/[A-Za-z0-9._/-]+\)$')
            or (length(prop.value)<=600 and prop.value ~ grad and prop.value !~* '(url|expression|image-set|element\(|attr\(|env\()')) then return false;end if;
    continue;
   end if;
   if prop.key not in ('color','background-color','background','background-size','background-position','background-repeat','background-attachment',
     'font-size','font-weight','font-family','font-style','line-height','letter-spacing','text-align','text-transform','text-decoration','text-shadow',
     'padding','margin','gap','border','border-color','border-width','border-style','border-radius','box-shadow','outline','opacity','transform','filter',
     'backdrop-filter','cursor','display','grid-template-columns','flex-direction','flex-wrap','align-items','justify-content','width','max-width','min-width',
     'height','min-height','overflow','order','transition','animation','animation-timeline') then return false;end if;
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
  end loop;end loop;
 return true;
exception when others then return false;
end $$;
revoke all on function public.landshop_valid_page_style(text) from public;
grant execute on function public.landshop_valid_page_style(text) to anon,authenticated;
