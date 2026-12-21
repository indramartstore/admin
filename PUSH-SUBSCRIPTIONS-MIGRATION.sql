create table if not exists public.admin_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fcm_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_push_subscriptions enable row level security;
revoke all on public.admin_push_subscriptions from anon;
grant select, insert, update, delete on public.admin_push_subscriptions to authenticated;
drop policy if exists "Admins manage their own push tokens" on public.admin_push_subscriptions;
create policy "Admins manage their own push tokens"
on public.admin_push_subscriptions
for all to authenticated
using (user_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
with check (user_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
