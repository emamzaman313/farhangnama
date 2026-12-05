-- Persist ordered media parts and allow non-previewable story attachments.
-- This migration mirrors the already-applied production schema migration
-- 20261205063607_large_story_media_parts and is intentionally additive/idempotent.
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

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_media_parts_array_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_media_parts_array_check
      check (jsonb_typeof(media_parts) = 'array');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_media_size_nonnegative_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_media_size_nonnegative_check
      check (media_size is null or media_size >= 0);
  end if;
end
$$;

update storage.buckets
set allowed_mime_types = null,
    file_size_limit = 157286400
where id = 'media';

commit;
