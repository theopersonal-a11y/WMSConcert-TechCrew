-- Run this once in the Supabase SQL editor.

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  color text not null default '#7DD3FC',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.cues (
  id uuid primary key default gen_random_uuid(),
  position int not null default 0,
  title text not null,
  kind text not null default 'cue' check (kind in ('cue', 'song', 'mc')),
  role_slugs text[] not null default '{}',
  color text,            -- null = auto; or green|red|yellow|blue|orange|#hex
  note text,
  status text not null default 'pending'
    check (status in ('pending', 'standby', 'go', 'done', 'skipped')),
  created_at timestamptz not null default now()
);

create table if not exists public.show_state (
  id int primary key default 1 check (id = 1),
  status text not null default 'PRE-SHOW'
    check (status in ('PRE-SHOW', 'LIVE', 'HOLD', 'INTERMISSION', 'ENDED')),
  banner_message text,
  updated_at timestamptz not null default now()
);

insert into public.show_state (id) values (1) on conflict do nothing;

-- Open access (anon key). Anyone with the URL can read AND write.
-- Fine for a private crew tool; tighten with Supabase Auth if needed.
alter table public.roles enable row level security;
alter table public.cues enable row level security;
alter table public.show_state enable row level security;

drop policy if exists "open roles" on public.roles;
drop policy if exists "open cues" on public.cues;
drop policy if exists "open show_state" on public.show_state;
create policy "open roles" on public.roles for all to anon, authenticated using (true) with check (true);
create policy "open cues" on public.cues for all to anon, authenticated using (true) with check (true);
create policy "open show_state" on public.show_state for all to anon, authenticated using (true) with check (true);

-- Table privileges for the API roles (newer Supabase projects don't grant these by default).
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.roles, public.cues, public.show_state to anon, authenticated;

-- Realtime (safe to re-run)
do $$
declare t text;
begin
  foreach t in array array['roles', 'cues', 'show_state'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
