-- Shared anti-spam counters only, no account ID, IP or text.
-- Apply and test in isolated environment before production.
begin;
create table public.feedback_public_rate (
  id boolean primary key check (id),
  minute_bucket timestamptz not null,
  day_bucket date not null,
  minute_count integer not null check (minute_count >= 0),
  day_count integer not null check (day_count >= 0)
);
alter table public.feedback_public_rate enable row level security;
revoke all on public.feedback_public_rate from public, anon, authenticated;
grant select,insert,update on public.feedback_public_rate to service_role;
create function public.claim_public_feedback_slot()
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  m timestamptz := date_trunc('minute',now());
  d date := (now() at time zone 'UTC')::date;
begin
  insert into public.feedback_public_rate as r (id,minute_bucket,day_bucket,minute_count,day_count)
  values (true,m,d,1,1)
  on conflict (id) do update set
    minute_bucket=m, day_bucket=d,
    minute_count=case when r.minute_bucket=m then r.minute_count+1 else 1 end,
    day_count=case when r.day_bucket=d then r.day_count+1 else 1 end
  where (r.minute_bucket<>m or r.minute_count<5)
    and (r.day_bucket<>d or r.day_count<100);
  return found;
end;
$$;
revoke all on function public.claim_public_feedback_slot() from public, anon, authenticated;
grant execute on function public.claim_public_feedback_slot() to service_role;
commit;
