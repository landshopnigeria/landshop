-- Staff invitation email (A02). The staff invites work records event
-- 'staff_invitation' (source staff_invitations, stage invited) with metadata
-- full_name, invite_url, role, access, expires, and upserts the invitee into
-- landshop_comm_contacts by email. Sent only when the email channel is on;
-- until then the admin copies the link by hand.
insert into public.landshop_comm_templates(id,subject,headline,body,sms,state,change_note,edited_at) values
('A02','You are invited to the Landshop staff workspace','You have been invited to Landshop.',
 'Hello {{full_name}},'||chr(10)||chr(10)||
 'You have been invited to join the Landshop staff workspace as {{role}}.'||chr(10)||chr(10)||
 'You will be able to use: {{access}}.'||chr(10)||chr(10)||
 'Accept your invitation here: {{invite_url}}'||chr(10)||chr(10)||
 'This link works once and expires on {{expires}}. Do not forward it. If you were not expecting this invitation, ignore this email or contact care@landshopnigeria.com.',
 null,'approved','Staff invitation email (17 Dec 2026)',now())
on conflict(id) do nothing;

insert into public.landshop_comm_delivery_rules(event_type,product,template_id,channel,purpose,enabled)
select 'staff_invitation',null,'A02','email','transactional',true
where not exists(select 1 from public.landshop_comm_delivery_rules where event_type='staff_invitation' and template_id='A02');
