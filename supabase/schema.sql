-- =====================================================================
-- Electronics 101 — sign-up database
-- Paste this whole file into Supabase → SQL Editor → Run.
-- Safe to re-run: it drops and recreates policies/grants, not data.
--
-- Security model
--   • The public website uses the "anon" (publishable) key. With it,
--     visitors can ONLY insert a sign-up. They cannot read, edit or
--     delete anything — not even their own row.
--   • Only emails listed in public.organizers can read the lists,
--     after logging in on /admin.html with a magic link.
--   • Constraints cap every field's length so the table can't be
--     stuffed with junk.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Organizers (who may view sign-ups) -----------------------
create table if not exists public.organizers (
  email text primary key check (email = lower(email))
);
alter table public.organizers enable row level security;
-- No policies on purpose: nobody can read/modify this through the API.
-- Manage it only from the Supabase dashboard / SQL editor.

-- 👇 EDIT THESE: both organizers' emails (lowercase), then run.
insert into public.organizers (email) values
  ('organizer.one@example.com'),
  ('organizer.two@example.com')
on conflict do nothing;

create or replace function public.is_organizer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organizers o
    where o.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke execute on function public.is_organizer() from public, anon;
grant  execute on function public.is_organizer() to authenticated;

-- ---------- Attendees ------------------------------------------------
create table if not exists public.attendees (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  email       text not null check (
                char_length(email) <= 254
                and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  interests   text[] not null default '{}' check (cardinality(interests) <= 20),
  notes       text check (char_length(notes) <= 1000),
  source      text check (char_length(source) <= 100)  -- e.g. ?src=tiktok-ep1
);
-- One sign-up per email (case-insensitive).
create unique index if not exists attendees_email_key on public.attendees (lower(email));

alter table public.attendees enable row level security;

-- ---------- Co-hosts (brands, companies, venues) --------------------
create table if not exists public.partners (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  partner_type     text not null default 'cohost' check (partner_type in ('cohost','sponsor','host','both')),
  brand            text not null check (char_length(btrim(brand)) between 1 and 160),
  contact_name     text not null check (char_length(btrim(contact_name)) between 1 and 120),
  contact_role     text check (char_length(contact_role) <= 120),
  email            text not null check (
                     char_length(email) <= 254
                     and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone            text check (char_length(phone) <= 40),
  website          text check (char_length(website) <= 300),
  preferred_dates  text check (char_length(preferred_dates) <= 300),
  has_venue        text check (has_venue in ('yes','no','not_sure')),
  venue_details    text check (char_length(venue_details) <= 1000),
  budget           text check (budget in ('in_kind','under_5k','5k_15k','15k_50k','50k_plus','not_sure')),
  target_audience  text check (char_length(target_audience) <= 1000),
  goals            text check (char_length(goals) <= 2000),
  source           text check (char_length(source) <= 100),
  -- internal fields, only organizers can change these
  status           text not null default 'new'
                   check (status in ('new','contacted','in_talks','confirmed','declined')),
  internal_notes   text check (char_length(internal_notes) <= 4000)
);
alter table public.partners enable row level security;

-- ---------- Column-level privileges ---------------------------------
-- Start from zero, then grant only what each role needs.
revoke all on public.attendees  from anon, authenticated;
revoke all on public.partners   from anon, authenticated;
revoke all on public.organizers from anon, authenticated;

-- Public form: insert only, and only the user-facing columns.
grant insert (name, email, interests, notes, source)
  on public.attendees to anon, authenticated;
grant insert (partner_type, brand, contact_name, contact_role, email, phone, website,
              preferred_dates, has_venue, venue_details, budget, target_audience, goals, source)
  on public.partners to anon, authenticated;

-- Organizers (RLS below narrows "authenticated" to organizers only).
grant select, delete on public.attendees to authenticated;
grant select, delete on public.partners  to authenticated;
grant update (status, internal_notes) on public.partners to authenticated;

-- ---------- Row-level security policies -----------------------------
drop policy if exists "public can sign up"         on public.attendees;
drop policy if exists "organizers read attendees"  on public.attendees;
drop policy if exists "organizers delete attendees" on public.attendees;
drop policy if exists "public can apply"           on public.partners;
drop policy if exists "organizers read partners"   on public.partners;
drop policy if exists "organizers update partners" on public.partners;
drop policy if exists "organizers delete partners" on public.partners;

create policy "public can sign up" on public.attendees
  for insert to anon, authenticated with check (true);
create policy "organizers read attendees" on public.attendees
  for select to authenticated using ((select public.is_organizer()));
create policy "organizers delete attendees" on public.attendees
  for delete to authenticated using ((select public.is_organizer()));

create policy "public can apply" on public.partners
  for insert to anon, authenticated with check (true);
create policy "organizers read partners" on public.partners
  for select to authenticated using ((select public.is_organizer()));
create policy "organizers update partners" on public.partners
  for update to authenticated
  using ((select public.is_organizer())) with check ((select public.is_organizer()));
create policy "organizers delete partners" on public.partners
  for delete to authenticated using ((select public.is_organizer()));
