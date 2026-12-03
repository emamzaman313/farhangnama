create table public.member_admin_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null check (action_type in ('ban','mute','warning','announcement')),
  title text not null default '',
  body text not null default '',
  reason text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  acknowledged_at timestamptz,
  check (action_type not in ('warning','announcement') or char_length(body) between 1 and 2000)
);

create index member_admin_actions_user_created_idx on public.member_admin_actions(user_id, created_at desc);
create index member_admin_actions_active_restriction_idx on public.member_admin_actions(user_id, action_type, expires_at) where revoked_at is null;

create table public.member_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active_seconds bigint not null default 0 check (active_seconds >= 0),
  last_seen_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.member_admin_actions enable row level security;
alter table public.member_activity enable row level security;
revoke all on public.member_admin_actions, public.member_activity from public, anon, authenticated;
grant select, insert, update, delete on public.member_admin_actions, public.member_activity to service_role;

create or replace function public.admin_member_auth_sessions(p_user_id uuid)
returns table(ip text, last_active_at timestamptz, user_agent text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'not authorized';
  end if;
  return query
    select s.ip::text, s.updated_at, s.user_agent
    from auth.sessions s
    where s.user_id = p_user_id
    order by s.updated_at desc
    limit 10;
end;
$$;
revoke all on function public.admin_member_auth_sessions(uuid) from public, anon, authenticated;
grant execute on function public.admin_member_auth_sessions(uuid) to service_role;

create or replace function public.record_member_activity(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'not authorized';
  end if;
  insert into public.member_activity(user_id, active_seconds, last_seen_at, updated_at)
  values (p_user_id, 0, now(), now())
  on conflict (user_id) do update set
    active_seconds = public.member_activity.active_seconds + case
      when extract(epoch from (now() - public.member_activity.last_seen_at)) between 20 and 120
        then floor(extract(epoch from (now() - public.member_activity.last_seen_at)))::bigint
      else 0 end,
    last_seen_at = now(), updated_at = now();
end;
$$;
revoke all on function public.record_member_activity(uuid) from public, anon, authenticated;
grant execute on function public.record_member_activity(uuid) to service_role;

create or replace function private.member_is_restricted(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.member_admin_actions a
    where a.user_id = p_user_id
      and a.action_type in ('ban','mute')
      and a.revoked_at is null
      and (a.expires_at is null or a.expires_at > now())
  );
$$;

create or replace function private.guard_restricted_member_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if exists (select 1 from public.user_roles r where r.user_id = actor_id and r.role = 'admin') then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if private.member_is_restricted(actor_id) then
    raise exception 'member account is temporarily restricted' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

revoke all on function private.member_is_restricted(uuid) from public, anon, authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'comments','post_reactions','support_requests','project_members',
    'content_submissions','content_versions','content_reviews',
    'support_tickets','support_messages','chat_sessions','chat_messages'
  ] loop
    if to_regclass('public.' || table_name) is not null then
      execute format('create trigger member_restriction_guard before insert or update or delete on public.%I for each row execute function private.guard_restricted_member_write()', table_name);
    end if;
  end loop;
end;
$$;
