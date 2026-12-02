-- Delivers appointment messages only to the assigned user or an authorized role administrator.
begin;
create function public.get_my_role_appointments()
returns table (
  assignment_id uuid, role_code text, role_name text, symbol text, badge_label text,
  duties text, limitations text, appointment_message text, permission_list text,
  status text, scope_type text, scope_id text, reason text, starts_at timestamptz,
  ends_at timestamptz, assigned_by uuid
)
language sql stable security definer set search_path = '' as $$
  select a.id, r.code, r.name, r.symbol, r.badge_label,
    coalesce(d.duties,r.duties), coalesce(d.limitations,r.limitations), coalesce(d.appointment_message,r.appointment_message),
    coalesce((select string_agg(rp.permission_code || ' [' || rp.scope_type || ']', ', ' order by rp.permission_code)
      from public.role_permissions rp where rp.role_code=r.code), 'بدون مجوز اختصاصی'),
    a.status, a.scope_type, a.scope_id, a.reason, a.starts_at, a.ends_at, a.assigned_by
  from public.user_role_assignments a join public.roles r on r.code=a.role_code
  left join private.role_details d on d.role_code=r.code
  where a.user_id=(select auth.uid()) or private.has_permission('role.role_assign','global',null)
  order by a.created_at desc;
$$;
revoke all on function public.get_my_role_appointments() from public,anon;
grant execute on function public.get_my_role_appointments() to authenticated;
comment on function public.get_my_role_appointments() is 'Returns appointment details and permission codes only for the assignee or authorized administrators.';
commit;
