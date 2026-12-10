-- Ordered partner referral rotation queue (automatic rollover after max_members verified)
create table if not exists public.partner_codes (
  code text primary key,
  link text not null,
  label text not null default '',
  priority integer not null default 1,
  max_members integer not null default 10 check (max_members >= 1 and max_members <= 1000),
  verified_count integer not null default 0 check (verified_count >= 0),
  status text not null default 'queued' check (status in ('active', 'queued', 'full', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.partner_codes enable row level security;

drop policy if exists "partner_codes_select_public" on public.partner_codes;
create policy "partner_codes_select_public" on public.partner_codes
  for select using (true);

drop policy if exists "partner_codes_admin_write" on public.partner_codes;
create policy "partner_codes_admin_write" on public.partner_codes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create index if not exists idx_partner_codes_priority on public.partner_codes (priority asc);

insert into public.partner_codes (code, link, label, priority, max_members, verified_count, status)
values
  ('tohstb0d83', 'https://one.justmarkets.link/a/tohstb0d83', 'Primary Partner Slot 01', 1, 10, 0, 'active'),
  ('p4cui0wkfz', 'https://one.justmarkets.link/a/p4cui0wkfz', 'Spillover Partner Slot 02', 2, 10, 0, 'queued')
on conflict (code) do nothing;
