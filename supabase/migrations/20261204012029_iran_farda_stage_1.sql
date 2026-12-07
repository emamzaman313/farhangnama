-- Iran-e Farda, Phase 1. Additive only; existing CultureNama tables are preserved.
begin;

create table if not exists public.future_ideas (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 4 and 180),
  summary text not null check (char_length(btrim(summary)) between 20 and 600),
  problem text not null check (char_length(btrim(problem)) between 10 and 5000),
  proposal text not null check (char_length(btrim(proposal)) between 10 and 8000),
  category text not null check (category in ('education','culture','environment','health','transport','architecture','tourism','science','technology','sports','family','public_services','local_economy','other')),
  province text check (province is null or char_length(btrim(province)) between 1 and 80),
  city text check (city is null or char_length(btrim(city)) between 1 and 80),
  visibility text not null default 'private' check (visibility in ('private','public')),
  status text not null default 'draft' check (status in ('draft','submitted','published','rejected','archived')),
  version integer not null default 1 check (version >= 1),
  review_note text check (review_note is null or char_length(review_note) <= 2000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint future_ideas_publication_state check (status = 'published' or published_at is null or status = 'archived')
);

create table if not exists public.future_idea_versions (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.future_ideas(id) on delete cascade,
  revision integer not null check (revision >= 1),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (idea_id, revision)
);

create table if not exists public.future_evidence (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.future_ideas(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 200),
  url text not null check (char_length(url) <= 1000 and url ~* '^https?://'),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.future_comments (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.future_ideas(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 2 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists future_ideas_public_created_idx
  on public.future_ideas (published_at desc) where visibility = 'public' and status = 'published';
create index if not exists future_ideas_author_created_idx
  on public.future_ideas (author_id, updated_at desc);
create index if not exists future_ideas_review_queue_idx
  on public.future_ideas (created_at asc) where status = 'submitted';
create index if not exists future_ideas_province_category_idx
  on public.future_ideas (province, category, published_at desc) where visibility = 'public' and status = 'published';
create index if not exists future_idea_versions_idea_idx
  on public.future_idea_versions (idea_id, revision desc);
create index if not exists future_evidence_idea_idx
  on public.future_evidence (idea_id, created_at desc);
create index if not exists future_comments_idea_idx
  on public.future_comments (idea_id, created_at asc);

-- Reuse the existing RBAC catalog. Roles already allowed to manage projects receive idea-review permission.
insert into public.permissions (code, resource, action, description)
values ('future_idea.review', 'future_idea', 'review', 'Review and publish submitted Iran-e Farda ideas')
on conflict (code) do nothing;

insert into public.role_permissions (role_code, permission_code, scope_type, restrictions)
select role_code, 'future_idea.review', 'global', restrictions
from public.role_permissions
where permission_code = 'project.manage_team' and scope_type = 'global'
on conflict (role_code, permission_code, scope_type) do nothing;

create or replace function private.guard_and_version_future_idea()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  is_reviewer boolean;
begin
  is_reviewer := private.is_site_superadmin()
    or private.has_permission('future_idea.review', 'global', null);

  if old.author_id = auth.uid() then
    if old.status in ('published', 'archived') then
      raise exception 'Published or archived ideas cannot be edited by their author';
    end if;
    if new.author_id is distinct from old.author_id
      or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at
      or new.published_at is distinct from old.published_at
      or new.review_note is distinct from old.review_note
      or new.status not in ('draft', 'submitted', 'rejected') then
      raise exception 'Authors may only edit their own unpublished idea content';
    end if;
  elsif not is_reviewer then
    raise exception 'Missing Iran-e Farda review permission';
  else
    if new.author_id is distinct from old.author_id then
      raise exception 'Idea ownership cannot be changed';
    end if;
    if new.status in ('published', 'rejected', 'archived') and old.status is distinct from new.status then
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
    if new.status = 'published' and old.status is distinct from 'published' then
      new.published_at := now();
    elsif new.status <> 'published' then
      new.published_at := null;
    end if;
  end if;

  if row(old.title, old.summary, old.problem, old.proposal, old.category, old.province, old.city, old.visibility)
     is distinct from
     row(new.title, new.summary, new.problem, new.proposal, new.category, new.province, new.city, new.visibility) then
    insert into public.future_idea_versions (idea_id, revision, snapshot, changed_by)
    values (
      old.id,
      old.version,
      jsonb_build_object(
        'title', old.title, 'summary', old.summary, 'problem', old.problem,
        'proposal', old.proposal, 'category', old.category, 'province', old.province,
        'city', old.city, 'visibility', old.visibility, 'status', old.status
      ),
      auth.uid()
    );
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

revoke all on function private.guard_and_version_future_idea() from public, anon, authenticated;

drop trigger if exists guard_and_version_future_idea on public.future_ideas;
create trigger guard_and_version_future_idea
before update on public.future_ideas
for each row execute function private.guard_and_version_future_idea();

alter table public.future_ideas enable row level security;
alter table public.future_idea_versions enable row level security;
alter table public.future_evidence enable row level security;
alter table public.future_comments enable row level security;

revoke all on public.future_ideas, public.future_idea_versions, public.future_evidence, public.future_comments
from public, anon, authenticated;
grant select on public.future_ideas, public.future_idea_versions, public.future_evidence, public.future_comments to anon, authenticated;
grant insert, update, delete on public.future_ideas to authenticated;
grant insert, delete on public.future_evidence, public.future_comments to authenticated;

drop policy if exists "Public and permitted users read future ideas" on public.future_ideas;
create policy "Public and permitted users read future ideas"
on public.future_ideas for select to anon, authenticated
using (
  (visibility = 'public' and status = 'published')
  or author_id = (select auth.uid())
  or private.is_site_superadmin()
  or private.has_permission('future_idea.review', 'global', null)
);

drop policy if exists "Members create own future idea drafts or submissions" on public.future_ideas;
create policy "Members create own future idea drafts or submissions"
on public.future_ideas for insert to authenticated
with check (
  author_id = (select auth.uid())
  and status in ('draft','submitted')
  and reviewed_by is null
  and reviewed_at is null
  and published_at is null
);

drop policy if exists "Authors and reviewers update future ideas" on public.future_ideas;
create policy "Authors and reviewers update future ideas"
on public.future_ideas for update to authenticated
using (
  (author_id = (select auth.uid()) and status in ('draft','submitted','rejected'))
  or private.is_site_superadmin()
  or private.has_permission('future_idea.review', 'global', null)
)
with check (
  author_id = (select auth.uid())
  or private.is_site_superadmin()
  or private.has_permission('future_idea.review', 'global', null)
);

drop policy if exists "Authors and reviewers delete future ideas" on public.future_ideas;
create policy "Authors and reviewers delete future ideas"
on public.future_ideas for delete to authenticated
using (
  (author_id = (select auth.uid()) and status in ('draft','rejected'))
  or private.is_site_superadmin()
  or private.has_permission('future_idea.review', 'global', null)
);

drop policy if exists "Visible idea owners read version history" on public.future_idea_versions;
create policy "Visible idea owners read version history"
on public.future_idea_versions for select to anon, authenticated
using (
  exists (
    select 1 from public.future_ideas i
    where i.id = idea_id and (
      (i.visibility = 'public' and i.status = 'published')
      or i.author_id = (select auth.uid())
      or private.is_site_superadmin()
      or private.has_permission('future_idea.review', 'global', null)
    )
  )
);

drop policy if exists "Visible idea owners read evidence" on public.future_evidence;
create policy "Visible idea owners read evidence"
on public.future_evidence for select to anon, authenticated
using (
  exists (
    select 1 from public.future_ideas i
    where i.id = idea_id and (
      (i.visibility = 'public' and i.status = 'published')
      or i.author_id = (select auth.uid())
      or private.is_site_superadmin()
      or private.has_permission('future_idea.review', 'global', null)
    )
  )
);

drop policy if exists "Idea authors add evidence" on public.future_evidence;
create policy "Idea authors add evidence"
on public.future_evidence for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.future_ideas i
    where i.id = idea_id and (
      i.author_id = (select auth.uid())
      or private.is_site_superadmin()
      or private.has_permission('future_idea.review', 'global', null)
    )
  )
);

drop policy if exists "Evidence authors and reviewers delete evidence" on public.future_evidence;
create policy "Evidence authors and reviewers delete evidence"
on public.future_evidence for delete to authenticated
using (
  created_by = (select auth.uid())
  or private.is_site_superadmin()
  or private.has_permission('future_idea.review', 'global', null)
);

drop policy if exists "Public ideas expose public comments" on public.future_comments;
create policy "Public ideas expose public comments"
on public.future_comments for select to anon, authenticated
using (
  exists (
    select 1 from public.future_ideas i
    where i.id = idea_id and (
      (i.visibility = 'public' and i.status = 'published')
      or i.author_id = (select auth.uid())
      or private.is_site_superadmin()
      or private.has_permission('future_idea.review', 'global', null)
    )
  )
);

drop policy if exists "Signed-in members comment on published public ideas" on public.future_comments;
create policy "Signed-in members comment on published public ideas"
on public.future_comments for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.future_ideas i
    where i.id = idea_id and i.visibility = 'public' and i.status = 'published'
  )
);

drop policy if exists "Members delete own future comments" on public.future_comments;
create policy "Members delete own future comments"
on public.future_comments for delete to authenticated
using (author_id = (select auth.uid()));

comment on table public.future_ideas is 'Iran-e Farda proposals. Public visibility requires both author opt-in and moderator publication.';
comment on table public.future_idea_versions is 'Automatically captured pre-edit snapshots. Private drafts remain visible only to their author and authorized reviewers.';
comment on table public.future_evidence is 'Citations and evidence attached to an Iran-e Farda idea; URLs are data and are not treated as verified claims.';
comment on table public.future_comments is 'Comments on published public ideas. Exact device location is not collected.';

commit;
