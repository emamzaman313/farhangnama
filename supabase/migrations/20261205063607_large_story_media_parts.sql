-- Store large story media as safe sub-50MB objects and expose the original file through a range-aware route.
begin;

alter table public.posts
  add column if not exists media_parts jsonb not null default '[]'::jsonb,
  add column if not exists media_size bigint,
  add column if not exists media_mime_type text,
  add column if not exists media_file_name text;

alter table public.posts
  drop constraint if exists posts_media_type_check;

alter table public.posts
  add constraint posts_media_type_check
  check (media_type in ('image', 'video', 'audio', 'file'));

alter table public.posts
  add constraint posts_media_parts_array_check
  check (jsonb_typeof(media_parts) = 'array');

alter table public.posts
  add constraint posts_media_size_nonnegative_check
  check (media_size is null or media_size >= 0);

update storage.buckets
set file_size_limit = 49000000,
    allowed_mime_types = null
where id = 'media';

commit;
