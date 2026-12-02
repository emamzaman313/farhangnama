-- Core data model for FarhangNama.
-- All public-schema tables are protected by RLS, and privileged roles are stored
-- separately from profile details so public profile reads never reveal permissions.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'همراه فرهنگ',
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

create table public.admin_allowlist (
  email text primary key,
  created_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete restrict,
  title text not null,
  caption text not null default '',
  category text not null default 'روایت محلی',
  location text not null default '',
  media_type text not null check (media_type in ('image', 'video')),
  media_url text not null,
  thumbnail_url text,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1200),
  visible boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.post_reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  post_id uuid references public.posts (id) on delete set null,
  amount_toman bigint not null check (amount_toman >= 1000),
  donor_name text,
  message text not null default '',
  transfer_reference text not null default '',
  payment_status text not null default 'awaiting_transfer'
    check (payment_status in ('awaiting_transfer', 'under_review', 'confirmed', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.site_settings (
  id smallint primary key default 1 check (id = 1),
  bank_name text not null default '',
  card_holder text not null default '',
  card_number text not null default '',
  iban text not null default '',
  donation_message text not null default 'از همراهی شما برای ادامهٔ کارهای فرهنگی سپاسگزاریم.',
  music_url text not null default '',
  music_title text not null default '',
  music_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create index posts_published_created_idx on public.posts (published, created_at desc);
create index comments_post_visible_created_idx on public.comments (post_id, visible, created_at desc);
create index support_requests_user_created_idx on public.support_requests (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.admin_allowlist enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.post_reactions enable row level security;
alter table public.support_requests enable row level security;
alter table public.site_settings enable row level security;

revoke all on public.admin_allowlist from public, anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.posts to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;
grant select on public.comments to anon, authenticated;
grant insert on public.comments to authenticated;
grant update, delete on public.comments to authenticated;
grant select, insert, delete on public.post_reactions to authenticated;
grant select, insert, update on public.support_requests to authenticated;
grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;

create policy "Public profiles are viewable"
  on public.profiles for select to anon, authenticated using (true);
create policy "Members can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Members can read their own role"
  on public.user_roles for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Published posts are public"
  on public.posts for select to anon, authenticated
  using (
    published
    or exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Admins can publish posts"
  on public.posts for insert to authenticated
  with check (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Admins can edit posts"
  on public.posts for update to authenticated
  using (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Admins can remove posts"
  on public.posts for delete to authenticated
  using (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );

create policy "Public can read visible comments"
  on public.comments for select to anon, authenticated
  using (
    visible
    or exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Members can submit pending comments"
  on public.comments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and not visible
  );
create policy "Admins can moderate comments"
  on public.comments for update to authenticated
  using (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Admins can remove comments"
  on public.comments for delete to authenticated
  using (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );

create policy "Reactions are visible"
  on public.post_reactions for select to anon, authenticated using (true);
create policy "Members can react as themselves"
  on public.post_reactions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Members can remove their own reactions"
  on public.post_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Members can view their own support requests"
  on public.support_requests for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Members can submit support requests for themselves"
  on public.support_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and payment_status = 'awaiting_transfer');
create policy "Admins can review support requests"
  on public.support_requests for update to authenticated
  using (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );

create policy "Site settings are public"
  on public.site_settings for select to anon, authenticated using (true);
create policy "Admins can update site settings"
  on public.site_settings for update to authenticated
  using (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_name text;
  assigned_role text;
begin
  chosen_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    split_part(coalesce(new.email, 'همراه فرهنگ'), '@', 1)
  );

  if exists (
    select 1 from public.admin_allowlist a
    where lower(a.email) = lower(new.email)
  ) then
    assigned_role := 'admin';
  else
    assigned_role := 'member';
  end if;

  insert into public.profiles (id, display_name)
  values (new.id, chosen_name);

  insert into public.user_roles (user_id, role)
  values (new.id, assigned_role);

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.admin_allowlist (email)
values ('mamadsokhari86@gmail.com')
on conflict (email) do nothing;

insert into public.user_roles (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = 'mamadsokhari86@gmail.com'
on conflict (user_id) do update set role = 'admin';

insert into public.site_settings (id)
values (1)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  157286400,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/avif',
    'video/mp4', 'video/webm',
    'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Media is publicly playable"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'media');
create policy "Admins can upload media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media'
    and exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Admins can replace media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'media'
    and exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  )
  with check (
    bucket_id = 'media'
    and exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
create policy "Admins can delete media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'media'
    and exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );
