-- Run this once in Supabase → SQL Editor → New query.
-- BEFORE running: replace YOUR_EMAIL_HERE (4 places below) with the email you'll sign in with.
-- (Edit it in the Supabase editor only — this file may end up in a public repo.)

create table if not exists public.books (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  title       text not null,
  author      text,
  genre       text,
  shelf       text not null default 'tbr' check (shelf in ('read', 'reading', 'tbr')),
  rating      smallint check (rating between 0 and 5),
  progress    smallint check (progress between 0 and 100),
  note        text,
  isbn        text,
  cover       text,          -- optional custom cover image URL
  cover_id    bigint,        -- Open Library cover id
  pages       int,
  year        int,
  color       text,          -- spine color
  color_auto  boolean not null default false,
  color_v     smallint,
  looked_up   boolean not null default false
);

alter table public.books enable row level security;

-- Everyone can see your shelves
drop policy if exists "Anyone can view books" on public.books;
create policy "Anyone can view books" on public.books
  for select using (true);

-- Only you can change them
drop policy if exists "Owner can add books" on public.books;
create policy "Owner can add books" on public.books
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'YOUR_EMAIL_HERE');

drop policy if exists "Owner can edit books" on public.books;
create policy "Owner can edit books" on public.books
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_EMAIL_HERE')
  with check ((auth.jwt() ->> 'email') = 'YOUR_EMAIL_HERE');

drop policy if exists "Owner can remove books" on public.books;
create policy "Owner can remove books" on public.books
  for delete to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_EMAIL_HERE');

-- Newer Supabase projects don't grant table access by default.
-- Visitors may read; signed-in users may write (the policies above still limit writes to your email).
grant select on public.books to anon, authenticated;
grant insert, update, delete on public.books to authenticated;
