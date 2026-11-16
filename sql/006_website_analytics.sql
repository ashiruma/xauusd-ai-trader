-- Run this in your Supabase SQL Editor (Dashboard > SQL Editor > New Query)
-- to persist all real live website visitor events permanently in the cloud.

create table if not exists public.website_analytics (
  id text primary key,
  timestamp timestamptz not null default now(),
  path text not null,
  country text default 'KE',
  country_name text default 'Kenya',
  city text default 'Nairobi',
  region text default 'Nairobi',
  device text default 'Desktop',
  browser text default 'Chrome',
  os text default 'Windows',
  referrer text default '',
  referrer_source text default 'Direct',
  is_ai_crawler boolean default false,
  crawler_name text,
  ip_anonymized text default '197.232.***.***',
  duration_ms integer default 0
);

-- Enable Row Level Security (RLS)
alter table public.website_analytics enable row level security;

-- Allow anonymous inserts from the client-side telemetry beacon
drop policy if exists "Allow anonymous insert from beacon" on public.website_analytics;
create policy "Allow anonymous insert from beacon" on public.website_analytics
  for insert with check (true);

-- Allow reading telemetry for analytics reporting
drop policy if exists "Allow select for reporting" on public.website_analytics;
create policy "Allow select for reporting" on public.website_analytics
  for select using (true);

-- Create index for fast time-series queries
create index if not exists idx_website_analytics_timestamp on public.website_analytics (timestamp desc);
create index if not exists idx_website_analytics_country on public.website_analytics (country);
create index if not exists idx_website_analytics_path on public.website_analytics (path);
