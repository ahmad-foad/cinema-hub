-- Movie Night cloud sync: run this once in your Supabase project (SQL Editor → New query → paste → Run).
-- It makes one private row per account. Row Level Security means each person can only ever read or change their own row.

create table if not exists public.movie_night_data (
    user_id    uuid primary key references auth.users (id) on delete cascade,
    data       jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

alter table public.movie_night_data enable row level security;

drop policy if exists "Read own lists" on public.movie_night_data;
drop policy if exists "Create own lists" on public.movie_night_data;
drop policy if exists "Update own lists" on public.movie_night_data;

create policy "Read own lists" on public.movie_night_data
    for select to authenticated using ((select auth.uid()) = user_id);

create policy "Create own lists" on public.movie_night_data
    for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Update own lists" on public.movie_night_data
    for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.movie_night_data to authenticated;
