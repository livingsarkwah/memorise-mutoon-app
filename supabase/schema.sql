-- Memorise: everything the app and the CMS need in Supabase.
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- It is safe to run again.
--
-- Tables
--   editors          who may use the CMS (add people by hand, see the end)
--   texts            drafts being edited in the CMS (editors only)
--   published_texts  what learners' apps download (everyone can read)
--   user_progress    each learner's synced progress (only they can read/write)
--   text_requests    "Request a text" from the app (anyone can send, editors read)
-- Storage
--   text-files       audio files, publicly readable, editors upload

-- ---------- editors ----------
create table if not exists public.editors (
  user_id uuid primary key references auth.users on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.editors enable row level security;

-- True when the signed-in user is an editor. "security definer" lets the
-- policies below call it without being able to read the editors table.
create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.editors where user_id = auth.uid());
$$;

drop policy if exists "editors see themselves" on public.editors;
create policy "editors see themselves" on public.editors
  for select using (user_id = auth.uid());

-- ---------- texts (drafts) ----------
create table if not exists public.texts (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  draft jsonb not null,               -- a whole TextPackage, see src/data/types.ts
  updated_at timestamptz not null default now()
);
alter table public.texts enable row level security;

drop policy if exists "editors manage drafts" on public.texts;
create policy "editors manage drafts" on public.texts
  for all using (public.is_editor()) with check (public.is_editor());

-- ---------- published_texts ----------
create table if not exists public.published_texts (
  id text primary key references public.texts on delete cascade,
  version integer not null,
  content jsonb not null,             -- the TextPackage learners get
  published_at timestamptz not null default now()
);
alter table public.published_texts enable row level security;

drop policy if exists "anyone reads published texts" on public.published_texts;
create policy "anyone reads published texts" on public.published_texts
  for select using (true);

drop policy if exists "editors publish" on public.published_texts;
create policy "editors publish" on public.published_texts
  for all using (public.is_editor()) with check (public.is_editor());

-- ---------- user_progress ----------
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  data jsonb not null,                -- name, progress and listening time
  updated_at timestamptz not null default now()
);
alter table public.user_progress enable row level security;

drop policy if exists "learners own their progress" on public.user_progress;
create policy "learners own their progress" on public.user_progress
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- text_requests ----------
create table if not exists public.text_requests (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 200),
  note text check (char_length(note) <= 2000),
  contact text check (char_length(contact) <= 200),
  created_at timestamptz not null default now(),
  handled boolean not null default false
);
alter table public.text_requests enable row level security;

drop policy if exists "anyone can request" on public.text_requests;
create policy "anyone can request" on public.text_requests
  for insert with check (handled = false);

drop policy if exists "editors read requests" on public.text_requests;
create policy "editors read requests" on public.text_requests
  for select using (public.is_editor());

drop policy if exists "editors update requests" on public.text_requests;
create policy "editors update requests" on public.text_requests
  for update using (public.is_editor());

-- ---------- table access ----------
-- Newer Supabase projects don't let the app touch new tables until it is
-- granted here. The policies above still decide which rows each person gets.
grant usage on schema public to anon, authenticated;
grant select on public.editors to authenticated;
grant select, insert, update, delete on public.texts to authenticated;
grant select on public.published_texts to anon;
grant select, insert, update, delete on public.published_texts to authenticated;
grant select, insert, update, delete on public.user_progress to authenticated;
grant insert on public.text_requests to anon;
grant select, insert, update on public.text_requests to authenticated;
grant execute on function public.is_editor() to anon, authenticated;

-- ---------- storage: audio ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('text-files', 'text-files', true, 52428800,
        array['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "editors upload text files" on storage.objects;
create policy "editors upload text files" on storage.objects
  for insert with check (bucket_id = 'text-files' and public.is_editor());

drop policy if exists "editors change text files" on storage.objects;
create policy "editors change text files" on storage.objects
  for update using (bucket_id = 'text-files' and public.is_editor());

drop policy if exists "editors delete text files" on storage.objects;
create policy "editors delete text files" on storage.objects
  for delete using (bucket_id = 'text-files' and public.is_editor());

-- ---------- making someone an editor ----------
-- 1. They sign in once to the CMS (cms.html) so they have an account.
-- 2. Run, with their email:
--      insert into public.editors (user_id)
--      select id from auth.users where email = 'them@example.com';

-- ---------- deleting your own account (required by Google Play) ----------
-- Removes the signed-in user; their progress row goes with them (on delete cascade).
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = public as $$
  delete from auth.users where id = auth.uid();
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
