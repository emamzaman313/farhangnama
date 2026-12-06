begin;

create table if not exists public.cultural_showcase_items (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(btrim(title)) between 2 and 120),
 summary text not null default '' check (char_length(summary) <= 500),
 detail text not null default '' check (char_length(detail) <= 8000),
 event_date date,
 location text not null default '' check (char_length(location) <= 120),
 organizer text not null default '' check (char_length(organizer) <= 120),
 impact text not null default '' check (char_length(impact) <= 1200),
 participants_count integer check (participants_count is null or participants_count between 0 and 10000000),
 tags text[] not null default '{}',
 project_url text not null default '' check (project_url = '' or project_url ~* '^https?://'),
 category text not null default 'سایر' check (char_length(category) <= 60),
 media_type text not null check (media_type in ('image','video')),
 object_path text not null unique,
 poster_path text,
 alt_text text not null default '',
 is_published boolean not null default false,
 is_featured boolean not null default false,
 sort_order integer not null default 100 check (sort_order between 0 and 9999),
 created_by uuid references auth.users(id) on delete set null,
 updated_by uuid references auth.users(id) on delete set null,
 published_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint cultural_showcase_poster_not_same check (poster_path is null or poster_path <> object_path)
);

create index if not exists cultural_showcase_public_order_idx
 on public.cultural_showcase_items(is_published,is_featured desc,sort_order,created_at desc);

alter table public.cultural_showcase_items enable row level security;
grant select on public.cultural_showcase_items to anon,authenticated;
grant insert,update,delete on public.cultural_showcase_items to authenticated;

drop policy if exists "Public can read published cultural showcase items" on public.cultural_showcase_items;
create policy "Public can read published cultural showcase items"
 on public.cultural_showcase_items for select to anon,authenticated using (is_published=true);

drop policy if exists "Admins can read all cultural showcase items" on public.cultural_showcase_items;
create policy "Admins can read all cultural showcase items"
 on public.cultural_showcase_items for select to authenticated
 using (exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

drop policy if exists "Admins can insert cultural showcase items" on public.cultural_showcase_items;
create policy "Admins can insert cultural showcase items"
 on public.cultural_showcase_items for insert to authenticated
 with check (exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin') and created_by=(select auth.uid()));

drop policy if exists "Admins can update cultural showcase items" on public.cultural_showcase_items;
create policy "Admins can update cultural showcase items"
 on public.cultural_showcase_items for update to authenticated
 using (exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'))
 with check (exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

drop policy if exists "Admins can delete cultural showcase items" on public.cultural_showcase_items;
create policy "Admins can delete cultural showcase items"
 on public.cultural_showcase_items for delete to authenticated
 using (exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('cultural-showcase','cultural-showcase',true,157286400,array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict(id) do update set public=true,file_size_limit=157286400,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Admins can read cultural showcase media" on storage.objects;
create policy "Admins can read cultural showcase media"
 on storage.objects for select to authenticated
 using (bucket_id='cultural-showcase' and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

drop policy if exists "Admins can upload cultural showcase media" on storage.objects;
create policy "Admins can upload cultural showcase media"
 on storage.objects for insert to authenticated
 with check (bucket_id='cultural-showcase' and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

drop policy if exists "Admins can update cultural showcase media" on storage.objects;
create policy "Admins can update cultural showcase media"
 on storage.objects for update to authenticated
 using (bucket_id='cultural-showcase' and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'))
 with check (bucket_id='cultural-showcase' and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

drop policy if exists "Admins can delete cultural showcase media" on storage.objects;
create policy "Admins can delete cultural showcase media"
 on storage.objects for delete to authenticated
 using (bucket_id='cultural-showcase' and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

commit;
