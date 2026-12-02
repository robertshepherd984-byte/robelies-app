-- Robelie's Bakeshop: database setup
-- Paste all of this into Supabase → SQL Editor → New query, then press Run.

-- 1. The recipes table
create table if not exists public.recipes (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  ingredients text not null default '',
  directions  text not null default '',
  photo_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2. Only signed-in users (you two) can see or change recipes
alter table public.recipes enable row level security;

drop policy if exists "recipes read"   on public.recipes;
drop policy if exists "recipes add"    on public.recipes;
drop policy if exists "recipes edit"   on public.recipes;
drop policy if exists "recipes delete" on public.recipes;

create policy "recipes read"   on public.recipes for select to authenticated using (true);
create policy "recipes add"    on public.recipes for insert to authenticated with check (true);
create policy "recipes edit"   on public.recipes for update to authenticated using (true) with check (true);
create policy "recipes delete" on public.recipes for delete to authenticated using (true);

-- 3. A private folder for recipe photos
insert into storage.buckets (id, name, public)
values ('recipe-photos', 'recipe-photos', false)
on conflict (id) do nothing;

drop policy if exists "photos read"   on storage.objects;
drop policy if exists "photos add"    on storage.objects;
drop policy if exists "photos edit"   on storage.objects;
drop policy if exists "photos delete" on storage.objects;

create policy "photos read"   on storage.objects for select to authenticated using (bucket_id = 'recipe-photos');
create policy "photos add"    on storage.objects for insert to authenticated with check (bucket_id = 'recipe-photos');
create policy "photos edit"   on storage.objects for update to authenticated using (bucket_id = 'recipe-photos');
create policy "photos delete" on storage.objects for delete to authenticated using (bucket_id = 'recipe-photos');
