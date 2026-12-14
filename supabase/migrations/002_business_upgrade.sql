-- Run after schema.sql and auto_accept.sql. The current production database has both.
-- Apply before deploying the matching API. All changes commit together.
begin;
create extension if not exists pgcrypto;

-- 1. Safely expand public.bookings with resolved location and appointment lifecycle fields
alter table public.bookings add column if not exists service_location text;
alter table public.bookings add column if not exists service_city text;
alter table public.bookings add column if not exists customer_id text;
alter table public.bookings add column if not exists private_notes text;
alter table public.bookings add column if not exists rescheduled_from text;
alter table public.bookings add column if not exists completed_at timestamptz;
alter table public.bookings add column if not exists cancelled_at timestamptz;

alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings
  add constraint bookings_status_check
  check (status in ('pending', 'approved', 'declined', 'completed', 'cancelled', 'no_show'));

create index if not exists idx_bookings_customer_id
  on public.bookings (customer_id);

-- Snapshot travel at reservation time. Existing mobile visits have a 30-minute buffer.
alter table public.bookings add column if not exists travel_buffer_snapshot integer
  not null default 30 check (travel_buffer_snapshot between 0 and 180);

-- Preserve the existing duration calculation and expand it by the saved travel window.
create or replace function public.tarasco_visit_window(d date, t text, kind text, mins integer, buffer_mins integer)
returns tsrange language sql immutable strict security invoker set search_path = '' as $$
  select tsrange(lower(slot) - travel, upper(slot) + travel, '[)')
  from (select public.tarasco_reserved_window(d,t,'studio',mins) as slot,
    make_interval(mins => case when kind = 'mobile' then buffer_mins else 0 end) as travel) visit;
$$;
revoke all on function public.tarasco_visit_window(date,text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.tarasco_visit_window(date,text,text,integer,integer) to service_role;

alter table public.bookings drop constraint if exists tarasco_no_overlapping_approvals;
alter table public.bookings add constraint tarasco_no_overlapping_approvals
  exclude using gist (public.tarasco_visit_window(booking_date,booking_time,experience,
                        scheduled_minutes,travel_buffer_snapshot) with &&)
  where (status in ('approved','completed'));

-- 2. Business Settings (single 'default' JSON configuration document)
create table if not exists public.business_settings (
  id text primary key default 'default',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_business_settings_updated_at on public.business_settings;
create trigger trg_business_settings_updated_at
  before update on public.business_settings
  for each row execute function public.set_updated_at();

-- 3. Customers directory (auto-populated, safe deduplication, private barber notes)
create table if not exists public.customers (
  id text primary key,
  full_name text not null,
  normalized_name text not null,
  phone text not null,
  normalized_phone text not null,
  email text not null,
  normalized_email text not null,
  preferred_payment_method text check (
    preferred_payment_method is null
    or preferred_payment_method in ('apple_pay', 'zelle', 'cash_app')
  ),
  private_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_customers_normalized_email
  on public.customers (normalized_email);

create index if not exists idx_customers_normalized_phone
  on public.customers (normalized_phone);

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- 4. Manual Financial Transactions Ledger (one canonical ledger record per appointment)
create table if not exists public.transactions (
  id text primary key,
  booking_id text unique references public.bookings(id) on delete set null,
  customer_id text references public.customers(id) on delete set null,
  customer_name text not null,
  customer_email text,
  customer_phone text,
  appointment_date date not null,
  transaction_date date not null,
  appointment_time text not null,
  service_booked_id text not null,
  service_booked_name text not null,
  actual_service_id text not null,
  actual_service_name text not null,
  additional_services jsonb not null default '[]'::jsonb,
  experience text not null check (experience in ('studio', 'mobile')),
  service_location text not null,
  service_city text not null,
  original_price numeric(10, 2) not null check (original_price >= 0),
  final_service_price numeric(10, 2) not null check (final_service_price >= 0),
  travel_fee numeric(10, 2) not null default 0 check (travel_fee >= 0),
  discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0),
  tip_amount numeric(10, 2) not null default 0 check (tip_amount >= 0),
  gross_received numeric(10, 2) not null default 0 check (gross_received >= 0),
  net_received numeric(10, 2) not null default 0,
  refund_amount numeric(10, 2) not null default 0 check (refund_amount >= 0),
  actual_payment_method text check (
    actual_payment_method is null
    or actual_payment_method in ('apple_pay', 'zelle', 'cash_app')
  ),
  payment_confirmation_ref text,
  payment_status text not null default 'unpaid' check (
    payment_status in ('unpaid', 'paid', 'partially_paid', 'refunded')
  ),
  payment_received_at timestamptz,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- If upgrading from an earlier schema draft, ensure transaction_date exists safely
alter table public.transactions add column if not exists transaction_date date;
update public.transactions set transaction_date = appointment_date where transaction_date is null;
alter table public.transactions alter column transaction_date set not null;

create index if not exists idx_transactions_date
  on public.transactions (transaction_date desc, appointment_date desc);

create index if not exists idx_transactions_payment_status
  on public.transactions (payment_status, actual_payment_method);

create index if not exists idx_transactions_customer_id
  on public.transactions (customer_id);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- 5. Permanent Append-Only Manual Payment Audit History
create table if not exists public.transaction_audit_logs (
  id text primary key,
  transaction_id text,
  booking_id text,
  entity_type text not null,
  entity_id text not null,
  action_type text not null,
  actor text not null default 'admin',
  previous_values jsonb,
  new_values jsonb,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at
  on public.transaction_audit_logs (created_at desc);

create index if not exists idx_audit_logs_transaction_id
  on public.transaction_audit_logs (transaction_id);

-- 6. Row Level Security & Explicit service_role Grants (automatic API grants disabled)
alter table public.business_settings enable row level security;
alter table public.customers enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_audit_logs enable row level security;

revoke all on table public.business_settings from public, anon, authenticated;
revoke all on table public.customers from public, anon, authenticated;
revoke all on table public.transactions from public, anon, authenticated;
revoke all on table public.transaction_audit_logs from public, anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update on table public.business_settings to service_role;
grant select, insert, update on table public.customers to service_role;
grant select, insert, update on table public.transactions to service_role;
grant select, insert on table public.transaction_audit_logs to service_role;

-- Keep financial edits and their before/after history in one database transaction.
alter table public.transactions add column if not exists audit_note text;
revoke update, delete, truncate on public.transaction_audit_logs from service_role;
create or replace function public.tarasco_log_payment_edit()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.transaction_audit_logs
    (id, transaction_id, booking_id, entity_type, entity_id, action_type, actor, previous_values, new_values, note)
  values ('AUD-' || gen_random_uuid(), new.id, new.booking_id, 'transaction', new.id,
    'transaction_updated', 'admin', to_jsonb(old), to_jsonb(new), new.audit_note);
  return new;
end;
$$;
revoke all on function public.tarasco_log_payment_edit() from public, anon, authenticated;
drop trigger if exists trg_tarasco_log_payment_edit on public.transactions;
create trigger trg_tarasco_log_payment_edit after update on public.transactions
  for each row execute function public.tarasco_log_payment_edit();

-- Preserve recorded payments and the original booked service when a visit is moved.
create or replace function public.tarasco_reschedule_ledger()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update public.transactions set
    appointment_date = new.booking_date,
    appointment_time = new.booking_time,
    experience = new.experience,
    service_location = coalesce(new.service_location, service_location),
    service_city = coalesce(new.service_city, service_city),
    transaction_date = case when payment_status = 'unpaid' then new.booking_date else transaction_date end,
    actual_service_id = case when payment_status = 'unpaid' then new.service_id else actual_service_id end,
    actual_service_name = case when payment_status = 'unpaid' then new.service_name else actual_service_name end,
    final_service_price = case when payment_status = 'unpaid' then new.total_price - new.travel_fee else final_service_price end,
    travel_fee = case when payment_status = 'unpaid' then new.travel_fee else travel_fee end,
    audit_note = 'Appointment rescheduled'
  where booking_id = new.id;
  return new;
end;
$$;
revoke all on function public.tarasco_reschedule_ledger() from public, anon, authenticated;
drop trigger if exists trg_tarasco_reschedule_ledger on public.bookings;
create trigger trg_tarasco_reschedule_ledger after update of rescheduled_from on public.bookings
  for each row execute function public.tarasco_reschedule_ledger();

notify pgrst, 'reload schema';
commit;
