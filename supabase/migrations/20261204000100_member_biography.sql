begin;

create table if not exists public.member_bios (
  id uuid primary key references auth.users(id) on delete cascade,
  headline text not null default '' check (char_length(headline) <= 120),
  bio text not null default '' check (char_length(bio) <= 1200),
  city text not null default '' check (char_length(city) <= 90),
  website text not null default '' check (char_length(website) <= 300),
  is_public boolean not null default true,
  show_public_roles boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.member_bios (id)
select id from public.profiles
on conflict (id) do nothing;

alter table public.member_bios enable row level security;
revoke all on table public.member_bios from public, anon, authenticated;
grant select on table public.member_bios to anon, authenticated;
grant insert, update on table public.member_bios to authenticated;

drop policy if exists "Members read public bios or own" on public.member_bios;
create policy "Members read public bios or own"
on public.member_bios for select to anon, authenticated
using (is_public is true or id = (select auth.uid()));

drop policy if exists "Members create own bio" on public.member_bios;
create policy "Members create own bio"
on public.member_bios for insert to authenticated
with check (id = (select auth.uid()));

drop policy if exists "Members update own bio" on public.member_bios;
create policy "Members update own bio"
on public.member_bios for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create or replace function private.ensure_member_bio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.member_bios (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.ensure_member_bio() from public, anon, authenticated;

drop trigger if exists ensure_member_bio_after_profile_insert on public.profiles;
create trigger ensure_member_bio_after_profile_insert
after insert on public.profiles
for each row execute function private.ensure_member_bio();

create or replace function public.get_public_member_profile(p_profile_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select case
      when b.id is null or b.is_public is not true then null
      else jsonb_build_object(
        'id', p.id,
        'display_name', p.display_name,
        'avatar_url', p.avatar_url,
        'headline', b.headline,
        'bio', b.bio,
        'city', b.city,
        'website', b.website,
        'joined_at', p.created_at,
        'roles', case when b.show_public_roles then coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', r.name,
            'symbol', r.symbol,
            'badge_label', r.badge_label
          ) order by r.ordinal)
          from public.user_role_assignments ura
          join public.roles r on r.code = ura.role_code
          where ura.user_id = p.id
            and ura.status = 'active'
            and ura.starts_at <= now()
            and (ura.ends_at is null or ura.ends_at > now())
        ), '[]'::jsonb) else '[]'::jsonb end,
        'published_posts_count', (
          select count(*) from public.posts posts
          where posts.author_id = p.id and posts.published is true
        )
      )
    end
    from public.profiles p
    left join public.member_bios b on b.id = p.id
    where p.id = p_profile_id
  );
$$;

revoke all on function public.get_public_member_profile(uuid) from public;
grant execute on function public.get_public_member_profile(uuid) to anon, authenticated;

comment on table public.member_bios is
  'Optional member biography and public-profile preferences. Public read is limited by is_public; writes are owner-only.';
comment on function public.get_public_member_profile(uuid) is
  'Returns a deliberately limited public member card only when the member has enabled public visibility.';

commit;
