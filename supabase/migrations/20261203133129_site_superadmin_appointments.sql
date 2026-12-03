-- Site-level superadmin grant for a verified, existing account.
-- This does not grant Supabase/Postgres service_role or infrastructure access.
create table private.site_superadmin_accounts (
  user_id uuid primary key references auth.users(id) on delete restrict,
  active boolean not null default true,
  grant_reason text not null,
  granted_at timestamptz not null default now()
);

alter table private.site_superadmin_accounts enable row level security;
revoke all on private.site_superadmin_accounts from public, anon, authenticated;

insert into private.site_superadmin_accounts (user_id, grant_reason)
select id, 'درخواست مالک سامانه برای دسترسی کامل درون‌سایتی بدون گردش تأیید انتصاب'
from auth.users
where lower(email) = lower('mamadsokhari86@gmail.com')
  and email_confirmed_at is not null
on conflict (user_id) do update set active = true;

create or replace function private.is_site_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from private.site_superadmin_accounts s
    where s.user_id = auth.uid() and s.active
  );
$$;
revoke all on function private.is_site_superadmin() from public, anon;
grant execute on function private.is_site_superadmin() to authenticated;

create or replace function public.is_site_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.is_site_superadmin(); $$;
revoke all on function public.is_site_superadmin() from public, anon;
grant execute on function public.is_site_superadmin() to authenticated;

create or replace function private.guard_role_assignment_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_site_superadmin() then
    if new.status = 'active' and new.accepted_at is null then
      new.accepted_at := now();
    end if;
    return new;
  end if;
  if new.assigned_by = new.user_id then
    raise exception 'A person cannot appoint themselves';
  end if;
  if new.status = 'active' then
    raise exception 'Appointments must be accepted by the appointee before access starts';
  end if;
  if new.role_code = 'role_01' and new.status <> 'pending_approval' then
    raise exception 'Owner appointments require two separate approvals';
  end if;
  if new.role_code <> 'role_01' and new.status not in ('pending_acceptance', 'pending_approval') then
    raise exception 'New appointments must await acceptance';
  end if;
  return new;
end;
$$;

create or replace function private.guard_role_assignment_update()
returns trigger language plpgsql set search_path = '' as $$
declare workflow_update boolean := coalesce(current_setting('app.allow_appointment_workflow', true), '') = 'true';
declare approval_count integer;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if private.is_site_superadmin() then
    if new.status = 'active' and new.accepted_at is null then
      new.accepted_at := now();
    end if;
    return new;
  end if;
  if workflow_update then
    return new;
  end if;
  if auth.uid() = old.user_id and old.status = 'pending_acceptance' and new.status in ('active', 'rejected') then
    if new.status = 'active' then
      if old.role_code = 'role_01' then
        select count(distinct approver_id)::integer into approval_count
        from public.role_assignment_approvals
        where assignment_id = old.id and decision = 'approved' and approver_id <> old.user_id;
        if approval_count < 2 then
          raise exception 'The owner role requires two independent approvals';
        end if;
      end if;
      new.accepted_at := now();
    else
      new.accepted_at := null;
    end if;
    return new;
  end if;
  if private.has_permission('role.role_revoke', 'global', null)
      and new.status in ('suspended', 'ended', 'cancelled')
      and old.status in ('pending_approval', 'pending_acceptance', 'active', 'suspended') then
    return new;
  end if;
  raise exception 'Appointment state transition is not permitted';
end;
$$;
