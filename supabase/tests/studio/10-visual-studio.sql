\set ON_ERROR_STOP 0
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
-- create + save
select id as page_id from public.studio_create_document('page','Test page','/test-page') \gset
select draft_rev from public.studio_save_draft(:'page_id',1,'[{"id":"abcd1234","type":"heading","props":{"text":"Hi"},"style":{"desktop":{"default":{"color":"#f26b10","border-top-left-radius":"12px"}},"mobile":{"hover":{"z-index":"5"}}}}]');
\echo EXPECT conflict:
select * from public.studio_save_draft(:'page_id',1,'[]');
\echo EXPECT invalid type:
select * from public.studio_save_draft(:'page_id',2,'[{"id":"abcd1234","type":"script","props":{}}]');
\echo EXPECT script text refused:
select * from public.studio_save_draft(:'page_id',2,'[{"id":"abcd1234","type":"paragraph","props":{"text":"<img src=x onerror=alert(1)>"}}]');
\echo EXPECT bad style refused:
select * from public.studio_save_draft(:'page_id',2,'[{"id":"abcd1234","type":"paragraph","props":{},"style":{"desktop":{"default":{"background-image":"url(https://evil.com/x.png)"}}}}]');
select * from public.studio_save_draft(:'page_id',2,'[{"id":"abcd1234","type":"paragraph","props":{},"style":{"desktop":{"default":{"color":"red;}body{display:none"}}}}]');
\echo EXPECT landshop bg ok:
select draft_rev from public.studio_save_draft(:'page_id',2,'[{"id":"abcd1234","type":"section","props":{},"style":{"desktop":{"default":{"background-image":"linear-gradient(rgba(0,0,0,0.4), rgba(0,0,0,0.4)), url(\"/owner/2026/slider-01.webp\")"}}},"children":[{"id":"kid12345","type":"heading","props":{"text":"Hello"}}]}]');
select kind,id is not null from public.studio_publish(:'page_id','First publish');
reset role; set role anon;
\echo EXPECT 1 row live:
select kind,title,jsonb_array_length(tree) from public.studio_public_documents('/test-page');
\echo EXPECT anon cannot read table:
select count(*) from public.studio_documents;
reset role; set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
-- schedule a future version: live stays old
select draft_rev from public.studio_save_draft(:'page_id',3,'[{"id":"zzzz1111","type":"paragraph","props":{"text":"future"}}]');
select kind from public.studio_publish(:'page_id','Scheduled',now()+interval '1 day');
\echo EXPECT still section (not future paragraph):
select tree->0->>'type' from public.studio_public_documents('/test-page');
-- rollback to first published
select id as v1 from public.studio_versions where document_id=:'page_id' and reason='First publish' \gset
select kind from public.studio_rollback(:'v1','Rollback test');
select tree->0->>'type' as after_rollback from public.studio_public_documents('/test-page');
select public.studio_restore(:'v1') as restored_rev;
-- user 2: no rights
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
\echo EXPECT access denied:
select * from public.studio_save_draft(:'page_id',5,'[]');
select count(*) as user2_sees from public.studio_documents;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.studio_set_grant('00000000-0000-0000-0000-000000000002','studio.edit',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select draft_rev as user2_saved from public.studio_save_draft(:'page_id',5,'[]');
\echo EXPECT publish denied for editor:
select * from public.studio_publish(:'page_id','x');
\echo EXPECT editor cannot publish a collection item:
insert into public.studio_collection_items(collection,title,data,status) values('faqs','Q','{"body":"A"}','published');
insert into public.studio_collection_items(collection,title,data) values('faqs','Q draft','{"body":"A"}');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
update public.studio_collection_items set status='published' where title='Q draft';
insert into public.studio_redirects(from_path,to_path) values('/old-page','/test-page');
select id as tok from public.studio_create_document('tokens','Design tokens',null,null,'{"colors":{"primary":"#2ba47a"}}') \gset
select kind from public.studio_publish(:'tok','tokens');
\echo EXPECT second tokens doc refused:
select * from public.studio_create_document('tokens','Again');
select id as sec from public.studio_create_document('section','Promo',null,'{"route":"/about","anchor":"","position":"end"}','[]') \gset
select kind from public.studio_publish(:'sec','promo');
reset role; set role anon;
select kind,count(*) from public.studio_public_documents('/about') group by kind order by kind;
select title from public.studio_public_collection('faqs');
select * from public.studio_public_redirects();
reset role;
select event_type,count(*) from public.audit_events group by 1 order by 1;
-- overlay editor longhands
select public.landshop_valid_page_style('{"base":{"border-top-left-radius":"12px","z-index":"3","position":"relative"}}') as overlay_longhand_ok, public.landshop_valid_page_style('{"base":{"evil-prop":"1"}}') as overlay_bad;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select kind from public.studio_publish(:'page_id','Sched2',now()+interval '2 day');
select id as sv from public.studio_versions where reason='Sched2' \gset
select public.studio_cancel_schedule(:'sv');
select count(*) as pending_after_cancel from public.studio_versions where document_id=:'page_id' and kind='published' and publish_at>now();
-- scoped access
select public.studio_grant_by_email('SCOPED@example.com','studio.publish','{/offers,content}') is not null as granted_scoped;
\echo EXPECT unknown email refused:
select public.studio_grant_by_email('nobody@example.com','studio.edit');
select email,permission,scope from public.studio_list_grants();
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select id as offer from public.studio_create_document('page','Offer','/offers/december',null,'[]') \gset
select kind from public.studio_publish(:'offer','scoped publish');
\echo EXPECT scoped user cannot edit a page outside /offers:
select * from public.studio_save_draft(:'page_id',(select draft_rev from public.studio_documents where id=:'page_id'),'[]');
\echo EXPECT scoped user cannot create a page outside scope:
select * from public.studio_create_document('page','Other','/other-page',null,'[]');
\echo EXPECT scoped user cannot change the design system:
select * from public.studio_save_draft(:'tok',(select draft_rev from public.studio_documents where id=:'tok'),'{}');
\echo EXPECT scoped user cannot move their page out of scope:
select * from public.studio_save_draft(:'offer',(select draft_rev from public.studio_documents where id=:'offer'),'[]',null,null,null,'/elsewhere');
insert into public.studio_collection_items(collection,title,data,status) values('faqs','Scoped Q','{"body":"A"}','published');
\echo EXPECT scoped user cannot add redirects:
insert into public.studio_redirects(from_path,to_path) values('/x-old','/offers/december');
\echo EXPECT scoped user cannot add media metadata:
insert into public.studio_media(path,alt) values('a.webp','x');
select count(*) as scoped_faq from public.studio_collection_items where title='Scoped Q';
