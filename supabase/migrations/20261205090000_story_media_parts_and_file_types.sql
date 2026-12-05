-- Expand story media support without changing existing posts or permissions.
begin;

alter table public.posts
  drop constraint if exists posts_media_type_check;

alter table public.posts
  add constraint posts_media_type_check
  check (media_type in ('image', 'video', 'audio', 'file'));

alter table public.posts
  add column if not exists media_parts jsonb not null default '[]'::jsonb,
  add column if not exists media_filename text,
  add column if not exists media_mime_type text;

alter table public.posts
  add constraint posts_media_parts_array_check
  check (jsonb_typeof(media_parts) = 'array');

-- Large originals are stored as <=49 MiB objects; do not reject uncommon MIME types.
update storage.buckets
set allowed_mime_types = null,
    file_size_limit = 157286400
where id = 'media';

commit;
