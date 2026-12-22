-- Migration 009: RLS hardening for analytics/support, server-side academy_progress state,
-- and unique MT5 account ID enforcement on profiles.

-- 1. Lock down website_analytics: remove public SELECT using (true); restrict SELECT/DELETE to admins (and service_role).
do $$
begin
  if to_regclass('public.website_analytics') is not null then
    alter table public.website_analytics enable row level security;

    drop policy if exists "Allow select for reporting" on public.website_analytics;
    drop policy if exists "website_analytics_select_admin" on public.website_analytics;
    create policy "website_analytics_select_admin" on public.website_analytics
      for select to authenticated
      using (
        coalesce((select is_admin from public.profiles where id = auth.uid()), false)
      );

    drop policy if exists "website_analytics_delete_admin" on public.website_analytics;
    create policy "website_analytics_delete_admin" on public.website_analytics
      for delete to authenticated
      using (
        coalesce((select is_admin from public.profiles where id = auth.uid()), false)
      );

    drop policy if exists "Allow anonymous insert from beacon" on public.website_analytics;
    create policy "Allow anonymous insert from beacon" on public.website_analytics
      for insert to anon, authenticated
      with check (true);

    revoke select, update, delete on public.website_analytics from anon;
  end if;
end
$$;

-- 2. Lock down support_tickets: prevent anonymous or authenticated user_id spoofing on INSERT.
do $$
begin
  if to_regclass('public.support_tickets') is not null then
    alter table public.support_tickets enable row level security;

    drop policy if exists "support_tickets_insert_any" on public.support_tickets;
    drop policy if exists "support_tickets_insert_anon" on public.support_tickets;
    create policy "support_tickets_insert_anon" on public.support_tickets
      for insert to anon
      with check (user_id is null);

    drop policy if exists "support_tickets_insert_authenticated" on public.support_tickets;
    create policy "support_tickets_insert_authenticated" on public.support_tickets
      for insert to authenticated
      with check (user_id is null or user_id = auth.uid());
  end if;
end
$$;

-- 3. Authoritative server-side academy progress, attempt counters, and study lockouts.
create table if not exists public.academy_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  completed_lessons integer[] not null default '{}',
  quiz_attempts jsonb not null default '{}'::jsonb,
  lockouts jsonb not null default '{}'::jsonb,
  state_version bigint not null default 1 check (state_version >= 1),
  updated_at timestamptz not null default now()
);

alter table public.academy_progress enable row level security;

drop policy if exists "academy_progress_select_own" on public.academy_progress;
create policy "academy_progress_select_own" on public.academy_progress
  for select to authenticated
  using (
    auth.uid() = user_id
    or coalesce((select is_admin from public.profiles where id = auth.uid()), false)
  );

revoke insert, update, delete on public.academy_progress from anon, authenticated;
grant select on public.academy_progress to authenticated;

-- 4. Prevent cross-user claiming of another member's MT5 account ID on profiles.
do $$
begin
  if to_regclass('public.profiles') is not null then
    create unique index if not exists profiles_mt5_account_id_unique_idx
      on public.profiles (mt5_account_id)
      where mt5_account_id is not null
        and btrim(mt5_account_id) <> ''
        and upper(btrim(mt5_account_id)) <> 'UNLINKED';
  end if;
end
$$;
