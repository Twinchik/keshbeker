-- Review and test in an isolated Supabase environment before production deployment.
-- No ordinary API role can read, update or delete feedback.
begin;
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (category in ('bug','idea','partnership','other')),
  message text not null check (char_length(btrim(message)) between 5 and 2000),
  contact text check (contact is null or char_length(contact) between 1 and 120),
  created_at timestamptz not null default now()
);
-- Server-assigned timestamp and owner cannot be overridden by client roles.
create unique index feedback_one_per_minute on public.feedback (user_id, date_trunc('minute', created_at at time zone 'UTC'));
alter table public.feedback enable row level security;
revoke all on table public.feedback from public, anon, authenticated;
grant insert (category,message,contact) on public.feedback to authenticated;
create policy feedback_insert_own on public.feedback for insert to authenticated
  with check ((select auth.uid()) = user_id);
commit;
