-- Olie Films: Supabase schema. Run once in Supabase Dashboard > SQL Editor.
-- After running: create the owner user in Authentication > Users (email + password),
-- turn OFF "Allow new users to sign up" in Authentication > Sign In / Providers,
-- then register the owner (see the bottom of this file).

-- ---------------------------------------------------------------- tables
create table if not exists public.films (
  id             uuid primary key default gen_random_uuid(),
  title          text not null,
  description    text,
  video_path     text,
  thumbnail_path text,
  sort_order     int  not null default 0,
  created_at     timestamptz not null default now()
);

create table if not exists public.people (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  role        text,
  image_path  text,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);

-- Single-row table holding the editable text of the site.
create table if not exists public.site_settings (
  id          int primary key default 1 check (id = 1),
  tagline     text,
  about_title text,
  about_text  text,
  motto       text,
  email       text,
  phone       text,
  instagram   text,
  twitter     text,
  website     text,
  gst_no      text,
  address     text,
  locations   text
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ---------------------------------------------------------------- owner check
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------- API access (grants)
-- Supabase projects can be created with "Grant API access to new tables automatically" turned off,
-- so the permissions are stated explicitly here. Row Level Security below then decides which rows
-- each role may actually read or change.
grant usage on schema public to anon, authenticated, service_role;

grant select on public.films, public.people, public.site_settings to anon, authenticated;
grant insert, update, delete on public.films, public.people, public.site_settings to authenticated;
grant select on public.admins to authenticated;
grant select on public.films to service_role;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------- row level security
alter table public.films         enable row level security;
alter table public.people        enable row level security;
alter table public.site_settings enable row level security;
alter table public.admins        enable row level security;

drop policy if exists "films public read"  on public.films;
drop policy if exists "films owner write"  on public.films;
create policy "films public read" on public.films for select using (true);
create policy "films owner write" on public.films for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "people public read" on public.people;
drop policy if exists "people owner write" on public.people;
create policy "people public read" on public.people for select using (true);
create policy "people owner write" on public.people for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings public read" on public.site_settings;
drop policy if exists "settings owner write" on public.site_settings;
create policy "settings public read" on public.site_settings for select using (true);
create policy "settings owner write" on public.site_settings for all
  using (public.is_admin()) with check (public.is_admin());

-- Signed-in users may only check whether they themselves are the owner.
drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select using (user_id = auth.uid());

-- ---------------------------------------------------------------- storage buckets
-- Thumbnails and people photos are public (anyone can view, only the owner can write).
-- film-videos is PRIVATE: there is deliberately no read policy for it, so nobody can open or
-- list a video directly. Visitors watch through short-lived links made by the play-url function.
-- Free plan caps any single file at 50 MB. On a paid plan raise the video limit below.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('film-videos',     'film-videos',     false, 52428800, array['video/mp4', 'video/webm']),
  ('film-thumbnails', 'film-thumbnails', true, 5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('people-images',   'people-images',   true, 5242880,  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media owner insert" on storage.objects;
drop policy if exists "media owner update" on storage.objects;
drop policy if exists "media owner delete" on storage.objects;

create policy "media owner insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('film-videos', 'film-thumbnails', 'people-images') and public.is_admin());
create policy "media owner update" on storage.objects for update to authenticated
  using (bucket_id in ('film-videos', 'film-thumbnails', 'people-images') and public.is_admin());
create policy "media owner delete" on storage.objects for delete to authenticated
  using (bucket_id in ('film-videos', 'film-thumbnails', 'people-images') and public.is_admin());

-- ---------------------------------------------------------------- starting text
insert into public.site_settings
  (id, tagline, about_title, about_text, motto, email, phone, instagram, twitter, website, gst_no, address, locations)
values (
  1,
  'Stories that stay.',
  'Every Story Deserves Cinema.',
  'Olie Films is an independent film production house founded by filmmaker Martin Jose, committed to producing visually striking and emotionally resonant stories that leave a lasting impact.',
  'We don''t just make films. We preserve emotions.',
  'filmsbyolie@gmail.com',
  '+91 96336 43606',
  '@olie.films',
  '@OlieFilms',
  'www.oliefilms.com',
  '32AAKFO077G1Z7',
  'Building No.: 523/497, Thykoodam Bund Road, Kochi, Ernakulam, Kerala – 682019',
  'Cochin · Bengaluru'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- register the owner (run AFTER creating the user)
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'owner@example.com';
