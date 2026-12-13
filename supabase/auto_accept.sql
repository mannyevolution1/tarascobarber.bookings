-- Apply after schema.sql. Existing bookings retain their dates, status and notification history.
-- Legacy rows use the original service catalog. New bookings snapshot the server's duration.
alter table public.bookings add column if not exists duration_snapshot integer
  check (duration_snapshot between 1 and 600);
alter table public.bookings add column if not exists scheduled_minutes integer
  generated always as (
    coalesce(duration_snapshot, case
      when service_id in ('beard-service','line-up') then 30
      when service_id in ('haircut','kids-haircut') then 45
      when service_id = 'father-son' then 90
      when service_id in ('haircut-beard','haircut-eyebrows','haircut-beard-eyebrows',
                          'haircut-hot-towel','haircut-design') then 60
      else 90 end)
  ) stored;

-- Local Pacific wall time. A half-open interval permits a service to start exactly
-- when the previous service (including its travel) ends.
create or replace function public.tarasco_reserved_window(d date, t text, kind text, mins integer)
returns tsrange language plpgsql immutable strict security invoker set search_path = '' as $$
declare
  starts timestamp;
  travel interval := case when kind = 'mobile' then interval '30 minutes' else interval '0' end;
begin
  if t !~ '^(1[012]|[1-9]):(00|30) (AM|PM)$' then
    raise exception 'Invalid booking time' using errcode = '22007';
  end if;
  starts := d + make_time((split_part(t,':',1)::int % 12) +
    case when right(t,2) = 'PM' then 12 else 0 end,
    left(split_part(t,':',2),2)::int, 0);
  return tsrange(starts - travel, starts + make_interval(mins => mins) + travel, '[)');
end;
$$;
revoke all on function public.tarasco_reserved_window(date,text,text,integer) from public, anon, authenticated;
grant execute on function public.tarasco_reserved_window(date,text,text,integer) to service_role;

-- Atomic across concurrent submissions and dashboard updates. Declining frees the interval.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.bookings'::regclass
                 and conname='tarasco_no_overlapping_approvals') then
    alter table public.bookings add constraint tarasco_no_overlapping_approvals
      exclude using gist (public.tarasco_reserved_window(booking_date,booking_time,experience,scheduled_minutes) with &&)
      where (status='approved');
  end if;
end;
$$;
notify pgrst, 'reload schema';
