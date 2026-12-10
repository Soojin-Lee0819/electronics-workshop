-- =====================================================================
-- Electronics 101 — sign-up database
-- Paste this whole file into Supabase → SQL Editor → Run.
-- Safe to re-run: tables and data are kept; functions/policies/grants
-- are recreated.
--
-- Security model (defense in depth)
--   1. The public website can NOT touch the tables at all. It can only
--      call two functions: join_waitlist() and submit_partner().
--      Those validate input, rate-limit by IP, and insert one row.
--      Nobody on the internet can read, list, edit or delete sign-ups.
--   2. Reading the lists requires ALL of:
--        • logged in via a one-time email link (no public sign-ups),
--        • email listed in public.organizers,
--        • a second factor (authenticator-app code, "aal2").
--   3. Every field has a length limit and email format check.
-- =====================================================================

create extension if not exists pgcrypto;
create schema if not exists private;           -- not exposed by the API
revoke all on schema private from public;

-- ---------- Organizers (who may view sign-ups) -----------------------
create table if not exists public.organizers (
  email text primary key check (email = lower(email))
);
alter table public.organizers enable row level security;
-- No policies on purpose: unreadable through the API.

-- 👇 EDIT THESE: both organizers' emails (lowercase), then run.
insert into public.organizers (email) values
  ('organizer.one@example.com'),
  ('organizer.two@example.com')
on conflict do nothing;

-- Is the logged-in user on the organizer list? (used by the dashboard UI)
create or replace function public.am_i_organizer()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organizers o
    where o.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- Organizer AND passed 2-factor in this session (used by every data policy)
create or replace function public.is_organizer()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.am_i_organizer()
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

revoke execute on function public.am_i_organizer() from public, anon;
revoke execute on function public.is_organizer()   from public, anon;
grant  execute on function public.am_i_organizer() to authenticated;
grant  execute on function public.is_organizer()   to authenticated;

-- ---------- Attendees (waitlist) -------------------------------------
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
create unique index if not exists attendees_email_key on public.attendees (lower(email));
alter table public.attendees enable row level security;

-- ---------- Co-hosts / sponsors -------------------------------------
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
  -- internal, organizers only
  status           text not null default 'new'
                   check (status in ('new','contacted','in_talks','confirmed','declined')),
  internal_notes   text check (char_length(internal_notes) <= 4000)
);
alter table public.partners enable row level security;

-- ---------- Rate limiting (private) ---------------------------------
create table if not exists private.rate_hits (
  bucket     text not null,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_hits_lookup on private.rate_hits (bucket, ip_hash, created_at);
create index if not exists rate_hits_time   on private.rate_hits (created_at);

-- Raises 'rate_limited' if this IP (or everyone together) is over the limit.
create or replace function private.check_rate_limit(
  p_bucket text, p_per_ip int, p_per_ip_window interval, p_global_per_hour int
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip      text;
  v_hash    text;
begin
  v_ip := coalesce(
    v_headers ->> 'cf-connecting-ip',
    v_headers ->> 'x-real-ip',
    nullif(btrim(split_part(v_headers ->> 'x-forwarded-for', ',', 1)), ''),
    'unknown');
  -- store a hash, never the raw IP
  v_hash := md5('e101-rate:' || v_ip);

  delete from private.rate_hits where created_at < now() - interval '1 day';

  if (select count(*) from private.rate_hits
        where bucket = p_bucket and ip_hash = v_hash
          and created_at > now() - p_per_ip_window) >= p_per_ip
     or (select count(*) from private.rate_hits
        where bucket = p_bucket and created_at > now() - interval '1 hour') >= p_global_per_hour
  then
    raise exception 'rate_limited' using errcode = 'P0429',
      hint = 'Too many submissions. Try again in a few minutes.';
  end if;

  insert into private.rate_hits (bucket, ip_hash) values (p_bucket, v_hash);
end;
$$;
revoke all on function private.check_rate_limit(text, int, interval, int) from public;

-- ---------- Public entry points (the ONLY things anon can call) -----
-- Returns 'ok' or 'duplicate'.
create or replace function public.join_waitlist(
  p_name text, p_email text, p_source text default null
) returns text language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_rate_limit('waitlist', 5, interval '10 minutes', 1000);
  insert into public.attendees (name, email, source)
  values (btrim(p_name), lower(btrim(p_email)), nullif(btrim(p_source), ''));
  return 'ok';
exception when unique_violation then
  return 'duplicate';
end;
$$;

create or replace function public.submit_partner(
  p_brand text, p_contact_name text, p_email text,
  p_contact_role text default null, p_phone text default null, p_website text default null,
  p_preferred_dates text default null, p_has_venue text default null, p_venue_details text default null,
  p_budget text default null, p_target_audience text default null, p_goals text default null,
  p_source text default null
) returns text language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_rate_limit('partner', 3, interval '1 hour', 200);
  insert into public.partners (
    brand, contact_name, email, contact_role, phone, website, preferred_dates,
    has_venue, venue_details, budget, target_audience, goals, source)
  values (
    btrim(p_brand), btrim(p_contact_name), lower(btrim(p_email)),
    nullif(btrim(p_contact_role), ''), nullif(btrim(p_phone), ''), nullif(btrim(p_website), ''),
    nullif(btrim(p_preferred_dates), ''), p_has_venue, nullif(btrim(p_venue_details), ''),
    p_budget, nullif(btrim(p_target_audience), ''), nullif(btrim(p_goals), ''),
    nullif(btrim(p_source), ''));
  return 'ok';
end;
$$;

revoke execute on function public.join_waitlist(text, text, text) from public;
revoke execute on function public.submit_partner(text, text, text, text, text, text, text, text, text, text, text, text, text) from public;
grant  execute on function public.join_waitlist(text, text, text) to anon, authenticated;
grant  execute on function public.submit_partner(text, text, text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- ---------- Table privileges: start from zero -----------------------
revoke all on public.attendees  from public, anon, authenticated;
revoke all on public.partners   from public, anon, authenticated;
revoke all on public.organizers from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;

-- Organizers only (RLS below narrows "authenticated" to 2FA'd organizers).
grant select, delete on public.attendees to authenticated;
grant select, delete on public.partners  to authenticated;
grant update (status, internal_notes) on public.partners to authenticated;

-- ---------- Row-level security policies -----------------------------
drop policy if exists "public can sign up"          on public.attendees;
drop policy if exists "organizers read attendees"   on public.attendees;
drop policy if exists "organizers delete attendees" on public.attendees;
drop policy if exists "public can apply"            on public.partners;
drop policy if exists "organizers read partners"    on public.partners;
drop policy if exists "organizers update partners"  on public.partners;
drop policy if exists "organizers delete partners"  on public.partners;

create policy "organizers read attendees" on public.attendees
  for select to authenticated using ((select public.is_organizer()));
create policy "organizers delete attendees" on public.attendees
  for delete to authenticated using ((select public.is_organizer()));

create policy "organizers read partners" on public.partners
  for select to authenticated using ((select public.is_organizer()));
create policy "organizers update partners" on public.partners
  for update to authenticated
  using ((select public.is_organizer())) with check ((select public.is_organizer()));
create policy "organizers delete partners" on public.partners
  for delete to authenticated using ((select public.is_organizer()));
