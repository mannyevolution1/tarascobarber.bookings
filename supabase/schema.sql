-- Tarasco Barber Shop — Production Supabase Schema
-- Safe to run multiple times without deleting or overwriting existing data.
-- Run this complete script in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. Bookings table (appointments remain pending until manually confirmed)
create table if not exists public.bookings (
  id text primary key,
  experience text not null check (experience in ('studio', 'mobile')),
  service_id text not null,
  service_name text not null,
  booking_date date not null,
  booking_time text not null,
  full_name text not null,
  phone text not null,
  email text not null,
  notes text,
  address text,
  city text,
  zip_code text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  total_price numeric(10, 2) not null check (total_price >= 0),
  travel_fee numeric(10, 2) not null default 0 check (travel_fee >= 0),
  idempotency_key text,
  client_ip_hash text,
  barber_email_sent boolean not null default false,
  customer_email_sent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safely upgrade pre-existing bookings tables without overwriting existing data
alter table public.bookings add column if not exists service_name text not null default '';
alter table public.bookings add column if not exists idempotency_key text;
alter table public.bookings add column if not exists client_ip_hash text;
alter table public.bookings add column if not exists barber_email_sent boolean not null default false;
alter table public.bookings add column if not exists customer_email_sent boolean not null default false;
alter table public.bookings add column if not exists updated_at timestamptz not null default now();

-- Query, rate-limit, and duplicate booking prevention indexes
create unique index if not exists idx_bookings_idempotency_key
  on public.bookings (idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_bookings_created_at
  on public.bookings (created_at desc);

create index if not exists idx_bookings_date_time_status
  on public.bookings (booking_date, booking_time, status);

create index if not exists idx_bookings_ip_hash_created
  on public.bookings (client_ip_hash, created_at desc);

-- Prevent the same customer email from holding multiple active (pending/approved) requests for the same slot
create unique index if not exists idx_bookings_unique_active_customer_slot
  on public.bookings (lower(email), booking_date, booking_time)
  where status in ('pending', 'approved');

-- Prevent two different appointments from both being approved for the exact same date and time slot
create unique index if not exists idx_bookings_unique_approved_slot
  on public.bookings (booking_date, booking_time)
  where status = 'approved';

-- Auto-update updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_bookings_updated_at on public.bookings;
create trigger trg_bookings_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- 2. Service Pricing table (synced with Admin Live Pricing Editor)
create table if not exists public.services_pricing (
  id text primary key,
  name text not null,
  duration text not null,
  duration_min integer not null check (duration_min > 0),
  price_come_to_me numeric(10, 2) not null check (price_come_to_me >= 0),
  price_mobile numeric(10, 2) not null check (price_mobile >= 0),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 3. Admin configuration & server-side session tokens
create table if not exists public.admin_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_sessions (
  token_hash text primary key,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_sessions_expires_at
  on public.admin_sessions (expires_at);

-- 4. Enable Row Level Security (RLS) on all tables
-- No public policies are defined, blocking anon and authenticated client access.
alter table public.bookings enable row level security;
alter table public.services_pricing enable row level security;
alter table public.admin_config enable row level security;
alter table public.admin_sessions enable row level security;

-- Revoke any public/client access
revoke all on table public.bookings from public, anon, authenticated;
revoke all on table public.services_pricing from public, anon, authenticated;
revoke all on table public.admin_config from public, anon, authenticated;
revoke all on table public.admin_sessions from public, anon, authenticated;

-- 5. Explicit grants for service_role (for projects with automatic API access grants disabled)
grant usage on schema public to service_role;
grant select, insert, update on table public.bookings to service_role;
grant select, insert, update, delete on table public.services_pricing to service_role;
grant select, insert, update on table public.admin_config to service_role;
grant select, insert, delete on table public.admin_sessions to service_role;
grant execute on function public.set_updated_at() to service_role;
