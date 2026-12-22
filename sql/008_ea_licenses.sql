-- Velarion EA runtime license keys and MT5 account bindings
-- Supports Free IB (1 JustMarkets MT5 account), Multi-Account (5), Unlimited, White-Label, and Source tiers.

create table if not exists public.ea_licenses (
  id uuid primary key default gen_random_uuid(),
  license_key text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  telegram_handle text,
  tier text not null default 'free_ib'
    check (tier in ('free_ib', 'multi_5', 'unlimited', 'white_label', 'source')),
  status text not null default 'pending_verification'
    check (status in ('pending_verification', 'active', 'suspended', 'revoked', 'expired')),
  broker text not null default 'JustMarkets',
  partner_code text,
  max_accounts integer not null default 1 check (max_accounts >= 1 and max_accounts <= 10000),
  bound_accounts jsonb not null default '[]'::jsonb,
  last_verified_at timestamptz,
  last_verified_account text,
  last_verified_version text,
  verification_count integer not null default 0 check (verification_count >= 0),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ea_licenses enable row level security;

drop policy if exists "ea_licenses_select_own" on public.ea_licenses;
create policy "ea_licenses_select_own" on public.ea_licenses
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "ea_licenses_admin_manage" on public.ea_licenses;
create policy "ea_licenses_admin_manage" on public.ea_licenses
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create index if not exists idx_ea_licenses_key on public.ea_licenses (license_key);
create index if not exists idx_ea_licenses_user_id on public.ea_licenses (user_id);
create index if not exists idx_ea_licenses_email on public.ea_licenses (lower(email));
create index if not exists idx_ea_licenses_status on public.ea_licenses (status);
