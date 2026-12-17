-- Workflow test for 20261217120000_landshop_platform_foundation.sql.
-- Run inside a transaction that is rolled back. Raises TEST_RESULT with a summary.
do $t$
declare r text:=''; c uuid; owner uuid; staff uuid; app uuid; inv uuid; pay uuid; rule uuid; j jsonb; up uuid; doc uuid;
 claims text;
begin
 select m.user_id into owner from public.organization_members m where m.role='owner' and m.status='active' limit 1;
 select m.user_id into staff from public.organization_members m where m.role='staff' and m.status='active' limit 1;
 c:=gen_random_uuid();
 insert into auth.users(id,email,raw_user_meta_data,created_at,email_confirmed_at) values(c,'flow@test.invalid','{"full_name":"Flow Customer","referral_code":"LSP03"}',now(),now());
 select user_id into up from public.referral_accounts where number=3;
 -- reward rule (owner) active on application approval, level 1 = direct upline
 perform set_config('request.jwt.claims',json_build_object('sub',owner)::text,true);
 rule:=public.landshop_admin_save_reward_rule(null,'Direct referral approved application','application_approved',1,500000,null,true);
 -- customer profile + application
 perform set_config('request.jwt.claims',json_build_object('sub',c)::text,true);
 perform public.landshop_update_my_profile('Flow Customer','+2348000000000','1990-01-01','female','Nigerian','Nigeria','Lagos','Ikeja','Alausa',null,'1 Test Street');
 insert into public.applications(applicant_id,kind,status,answers) values(c,'inspection','draft','{}') returning id into app;
 update public.applications set status='submitted' where id=app;
 r:=r||' history='||(select string_agg(coalesce(old_status,'-')||'>'||new_status,',' order by id) from public.application_status_history where application_id=app);
 begin perform public.landshop_admin_application_decision(app,'approved','x'); r:=r||' CUSTOMER_DECIDED'; exception when others then r:=r||' cust_decide_blocked'; end;
 -- staff without permission
 perform set_config('request.jwt.claims',json_build_object('sub',staff)::text,true);
 begin perform public.landshop_admin_application_decision(app,'approved','x'); r:=r||' STAFF_DECIDED'; exception when others then r:=r||' staff_blocked'; end;
 -- owner: info needed -> customer responds -> approve
 perform set_config('request.jwt.claims',json_build_object('sub',owner)::text,true);
 perform public.landshop_admin_application_decision(app,'info_needed','Please confirm your preferred inspection date');
 perform set_config('request.jwt.claims',json_build_object('sub',c)::text,true);
 perform public.landshop_respond_my_application(app,'{"preferred_date":"2027-01-10"}','Added my preferred date');
 perform set_config('request.jwt.claims',json_build_object('sub',owner)::text,true);
 perform public.landshop_admin_application_decision(app,'approved','Approved after review');
 r:=r||' | final='||(select status from public.applications where id=app)||' steps='||(select count(*) from public.application_status_history where application_id=app);
 r:=r||' reward_for_upline='||coalesce((select status||':'||amount_kobo from public.referral_reward_events where user_id=up and rule_id=rule),'none');
 r:=r||' wallet_pending='||(select pending_kobo from public.referral_wallets where user_id=up);
 r:=r||' notifications='||(select count(*) from public.customer_notifications where user_id=c);
 -- investment with 3 instalments, two payments, one reversal
 inv:=public.landshop_admin_create_investment(c,app,null,null,'Famous Gardens plot','land',current_date,1000000,'instalment',3,current_date,'Contract dated today',null);
 r:=r||' | schedule='||(select string_agg(amount_kobo::text,'+' order by sequence) from public.investment_instalments where investment_id=inv);
 pay:=public.landshop_admin_record_payment(inv,500000,now(),'bank_transfer','TRX-001',null,'first');
 perform public.landshop_admin_record_payment(inv,500000,now(),'bank_transfer','TRX-002',null,'second');
 r:=r||' after2='||(select status from public.investments where id=inv)||'/'||(select string_agg(status,',' order by sequence) from public.investment_instalments where investment_id=inv);
 perform public.landshop_admin_reverse_payment(pay,'Bank reported the transfer as failed');
 r:=r||' afterReverse='||(select status from public.investments where id=inv)||'/'||(select string_agg(status||':'||paid_kobo,',' order by sequence) from public.investment_instalments where investment_id=inv);
 begin delete from public.investment_payments where id=pay; r:=r||' PAYMENT_DELETED'; exception when others then r:=r||' payment_delete_blocked'; end;
 perform set_config('request.jwt.claims',json_build_object('sub',c)::text,true);
 j:=public.landshop_my_investments(); r:=r||' my.paid='||(j->0->>'paid_kobo')||' next='||coalesce(j->0->'next_due'->>'amount_kobo','none');
 -- documents
 insert into storage.objects(bucket_id,name) values('landshop-customer-files',c||'/documents/id.pdf');
 doc:=public.landshop_register_my_document('government_id',c||'/documents/id.pdf','id.pdf','application/pdf',1000,repeat('a',64));
 begin perform public.landshop_register_my_document('government_id',c||'/documents/id.pdf','id.pdf','application/pdf',1000,repeat('a',64)); r:=r||' DUP_ALLOWED'; exception when others then r:=r||' dup_blocked'; end;
 begin perform public.landshop_register_my_document('government_id',up||'/documents/x.pdf','x.pdf','application/pdf',1,repeat('b',64)); r:=r||' FOREIGN_PATH'; exception when others then r:=r||' foreign_path_blocked'; end;
 -- projections: author cannot self-approve
 perform set_config('request.jwt.claims',json_build_object('sub',owner)::text,true);
 j:=to_jsonb(public.landshop_admin_save_assumptions(null,'Land 2027 base case','land',8,null,'Board paper 2026-12','Property values can fall as well as rise; this is not a guarantee.',current_date,null));
 begin perform public.landshop_admin_decide_assumptions((j#>>'{}')::uuid,'approved'); r:=r||' SELF_APPROVED'; exception when others then r:=r||' self_approve_blocked'; end;
 r:=r||' audit='||(select count(*) from public.audit_events);
 begin delete from public.audit_events; r:=r||' AUDIT_DELETED'; exception when others then r:=r||' audit_delete_blocked'; end;
 raise exception 'TEST_RESULT %',r;
end $t$;
