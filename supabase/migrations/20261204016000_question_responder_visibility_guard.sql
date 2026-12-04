-- Restrict the responder picker to roles that can both see and work on assigned cases.
-- This avoids offering a responder whose role can draft answers but cannot read the case under RLS.
create or replace function public.get_question_responders(p_question_id uuid)
returns table(user_id uuid, display_name text, role_names text)
language sql
stable
security definer
set search_path = ''
as $function$
  with authorized_question as (
    select q.id from public.community_questions q
    where q.id = p_question_id and auth.uid() is not null and (
      private.has_permission('question.assign', 'global', null)
      or (private.has_permission('question.assign', 'assigned', q.id::text) and exists (
        select 1 from public.question_assignments own_assignment
        where own_assignment.question_id = q.id
          and own_assignment.assigned_to = (select auth.uid())
          and own_assignment.status = 'active'
      ))
    )
  ), eligible AS (
    select assignment.user_id, role.name as role_name
    from public.user_role_assignments assignment
    join public.roles role on role.code = assignment.role_code and role.active
    join public.role_permissions mapping on mapping.role_code = role.code
    where assignment.status = 'active'
      and assignment.starts_at <= now()
      and (assignment.ends_at is null or assignment.ends_at > now())
      and mapping.permission_code = 'question.answer_draft'
      and mapping.scope_type in ('assigned', 'global')
      and (assignment.scope_type = mapping.scope_type or assignment.scope_type = 'global')
      and exists (
        select 1 from public.role_permissions visibility
        where visibility.role_code = role.code
          and visibility.permission_code = 'question.view_assigned'
          and visibility.scope_type in ('assigned', 'global')
          and (assignment.scope_type = visibility.scope_type or assignment.scope_type = 'global')
      )
      and exists (select 1 from authorized_question)
    union all
    select admin.user_id, 'مدیر سامانه'
    from public.user_roles admin
    where admin.role = 'admin' and exists (select 1 from authorized_question)
  )
  select eligible.user_id,
         coalesce(profile.display_name, 'پاسخ‌گوی فرهنگ‌نما'),
         string_agg(distinct eligible.role_name, '، ' order by eligible.role_name)
  from eligible
  left join public.profiles profile on profile.id = eligible.user_id
  group by eligible.user_id, profile.display_name
  order by coalesce(profile.display_name, 'پاسخ‌گوی فرهنگ‌نما');
$function$;
