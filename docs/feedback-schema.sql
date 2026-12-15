-- Technical anti-spam metadata only; no feedback text or contact details stored.
-- Review and test in an isolated Supabase environment before production.
begin;
create table public.feedback_rate_limit (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_attempt timestamptz not null
);
alter table public.feedback_rate_limit enable row level security;
revoke all on table public.feedback_rate_limit from public, anon, authenticated;
grant select,insert,update on public.feedback_rate_limit to service_role;
create function public.claim_feedback_slot(p_uid uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.feedback_rate_limit (user_id,last_attempt) values (p_uid,now())
  on conflict (user_id) do update set last_attempt=excluded.last_attempt
  where feedback_rate_limit.last_attempt <= now()-interval '1 minute';
  return found;
end;
$$;
revoke all on function public.claim_feedback_slot(uuid) from public, anon, authenticated;
grant execute on function public.claim_feedback_slot(uuid) to service_role;
commit;
