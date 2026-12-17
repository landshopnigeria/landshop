-- One-time codes for confirming that a phone number or email belongs to the person
-- filling a form. Only the server (service role) reads or writes this table.
-- Addresses and codes are stored as keyed hashes, never in plain text.
create table if not exists public.landshop_comm_otps(
 id uuid primary key default gen_random_uuid(),
 to_hash text not null check (to_hash ~ '^[0-9a-f]{64}$'),
 purpose text not null check (purpose ~ '^[a-z][a-z0-9_]{2,30}$'),
 channel text not null check (channel in ('email','whatsapp','sms')),
 code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
 attempts integer not null default 0 check (attempts between 0 and 10),
 expires_at timestamptz not null,
 consumed_at timestamptz,
 ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
 provider_status text check (provider_status is null or char_length(provider_status)<=40),
 created_at timestamptz not null default now()
);
create index if not exists landshop_comm_otps_lookup_idx on public.landshop_comm_otps(to_hash,purpose,created_at desc);
create index if not exists landshop_comm_otps_ip_idx on public.landshop_comm_otps(ip_hash,created_at desc);
alter table public.landshop_comm_otps enable row level security;
revoke all on public.landshop_comm_otps from public,anon,authenticated;
grant select,insert,update,delete on public.landshop_comm_otps to service_role;
