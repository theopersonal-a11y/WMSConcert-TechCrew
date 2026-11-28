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

-- Realtime
alter publication supabase_realtime add table public.roles;
alter publication supabase_realtime add table public.cues;
alter publication supabase_realtime add table public.show_state;
