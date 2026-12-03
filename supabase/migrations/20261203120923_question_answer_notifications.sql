-- Store private answers with their summary and citations so both account holders and guests can read them.
begin;

alter table public.question_messages
  add column answer_short text not null default '' check (char_length(answer_short) <= 1200),
  add column sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array');

grant insert (question_id, author_kind, author_id, body, is_internal, answer_short, sources)
  on public.question_messages to authenticated;

create policy "Members read their own questions" on public.community_questions
  for select to authenticated using (created_by = (select auth.uid()));

create policy "Members read non-internal replies to their questions" on public.question_messages
  for select to authenticated using (
    author_kind = 'staff' and is_internal = false and exists (
      select 1 from public.community_questions q
      where q.id = question_messages.question_id and q.created_by = (select auth.uid())
    )
  );

create function private.notify_question_answer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  asker_id uuid;
  in_app_enabled boolean := true;
begin
  if new.author_kind <> 'staff' or new.is_internal or length(trim(new.body)) = 0 then return new; end if;

  select q.created_by into asker_id
  from public.community_questions q where q.id = new.question_id;
  if asker_id is null or asker_id = new.author_id then return new; end if;

  select preference.in_app_enabled into in_app_enabled
  from public.notification_preferences preference
  where preference.user_id = asker_id and preference.notification_type = 'question_answer';
  if in_app_enabled is false then return new; end if;

  insert into public.notifications (user_id, notification_type, title, body, href)
  values (
    asker_id,
    'question_answer',
    'پاسخ پرسش شما آماده است',
    coalesce(nullif(trim(new.answer_short), ''), left(regexp_replace(trim(new.body), '\s+', ' ', 'g'), 180)),
    '/dialogue/answers/' || new.question_id::text
  );
  return new;
end;
$$;
revoke all on function private.notify_question_answer() from public, anon, authenticated;
create trigger notify_question_asker_after_staff_answer
  after insert on public.question_messages
  for each row execute function private.notify_question_answer();

create function public.get_question_responders(p_question_id uuid)
returns table (user_id uuid, display_name text, role_names text)
language sql stable security definer set search_path = '' as $$
  with authorized_question as (
    select q.id from public.community_questions q
    where q.id = p_question_id and auth.uid() is not null and (
      private.has_permission('question.assign', 'global', null)
      or (private.has_permission('question.assign', 'assigned', q.id::text) and exists (
        select 1 from public.question_assignments own_assignment
        where own_assignment.question_id = q.id and own_assignment.assigned_to = (select auth.uid()) and own_assignment.status = 'active'
      ))
    )
  ), eligible AS (
    select assignment.user_id, role.name as role_name
    from public.user_role_assignments assignment
    join public.roles role on role.code = assignment.role_code and role.active
    join public.role_permissions mapping on mapping.role_code = role.code
    where assignment.status = 'active' and assignment.starts_at <= now()
      and (assignment.ends_at is null or assignment.ends_at > now())
      and mapping.permission_code = 'question.answer_draft'
      and mapping.scope_type in ('assigned', 'global')
      and (assignment.scope_type = mapping.scope_type or assignment.scope_type = 'global')
      and exists (select 1 from authorized_question)
    union all
    select admin.user_id, 'مدیر سامانه'
    from public.user_roles admin
    where admin.role = 'admin' and exists (select 1 from authorized_question)
  )
  select eligible.user_id, coalesce(profile.display_name, 'پاسخ‌گوی فرهنگ‌نما'), string_agg(distinct eligible.role_name, '، ' order by eligible.role_name)
  from eligible
  left join public.profiles profile on profile.id = eligible.user_id
  group by eligible.user_id, profile.display_name
  order by coalesce(profile.display_name, 'پاسخ‌گوی فرهنگ‌نما');
$$;

create function public.assign_question_responder(
  p_question_id uuid,
  p_assignee_id uuid,
  p_assignment_kind text default 'primary'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  assignment_id uuid;
  can_assign boolean;
  eligible_responder boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_assignment_kind not in ('primary', 'specialist', 'reviewer') then raise exception 'Invalid assignment kind'; end if;

  select exists (
    select 1 from public.community_questions q where q.id = p_question_id and (
      private.has_permission('question.assign', 'global', null)
      or (private.has_permission('question.assign', 'assigned', q.id::text) and exists (
        select 1 from public.question_assignments own_assignment
        where own_assignment.question_id = q.id and own_assignment.assigned_to = (select auth.uid()) and own_assignment.status = 'active'
      ))
    )
  ) into can_assign;
  if not can_assign then raise exception 'Question assignment permission required'; end if;

  select exists (
    select 1 from public.user_role_assignments assignment
    join public.roles role on role.code = assignment.role_code and role.active
    join public.role_permissions mapping on mapping.role_code = role.code
    where assignment.user_id = p_assignee_id and assignment.status = 'active'
      and assignment.starts_at <= now() and (assignment.ends_at is null or assignment.ends_at > now())
      and mapping.permission_code = 'question.answer_draft'
      and mapping.scope_type in ('assigned', 'global')
      and (assignment.scope_type = mapping.scope_type or assignment.scope_type = 'global')
    union all
    select 1 from public.user_roles admin where admin.user_id = p_assignee_id and admin.role = 'admin'
  ) into eligible_responder;
  if not eligible_responder then raise exception 'The selected member cannot answer questions'; end if;

  insert into public.question_assignments (question_id, assigned_to, assigned_by, assignment_kind)
  values (p_question_id, p_assignee_id, (select auth.uid()), p_assignment_kind)
  on conflict (question_id, assigned_to, assignment_kind) where status = 'active'
  do update set updated_at = now()
  returning id into assignment_id;

  update public.community_questions set status = case when status in ('received', 'triage', 'categorized') then 'assigned' else status end
  where id = p_question_id;

  insert into public.audit_logs (actor_id, action, resource_type, resource_id, reason, metadata)
  values ((select auth.uid()), 'question.assigned', 'community_question', p_question_id::text, 'Assigned to an eligible responder', jsonb_build_object('assignee_id', p_assignee_id, 'assignment_kind', p_assignment_kind));

  return assignment_id;
end;
$$;

create function public.submit_question_response(
  p_question_id uuid,
  p_status text,
  p_body text,
  p_answer_short text,
  p_sources jsonb,
  p_publish boolean,
  p_public_question text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  asker_id uuid;
  response_id uuid;
  response_body text := trim(coalesce(p_body, ''));
  response_short text := nullif(trim(coalesce(p_answer_short, '')), '');
  can_respond boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select q.created_by into asker_id from public.community_questions q where q.id = p_question_id;
  if not found then raise exception 'Question not found'; end if;

  select
    private.has_permission('question.assign', 'global', null)
    or private.has_permission('question.answer_draft', 'global', null)
    or (private.has_permission('question.answer_draft', 'assigned', p_question_id::text) and exists (
      select 1 from public.question_assignments assignment
      where assignment.question_id = p_question_id and assignment.assigned_to = (select auth.uid()) and assignment.status = 'active'
    ))
  into can_respond;
  if not can_respond then raise exception 'Question response permission required'; end if;

  if response_body <> '' then
    if char_length(response_body) > 8000 then raise exception 'Answer is too long'; end if;
    if response_short is null then response_short := left(regexp_replace(response_body, '\s+', ' ', 'g'), 180); end if;
    if char_length(response_short) > 1200 then raise exception 'Answer summary is too long'; end if;
    if jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) = 0 then raise exception 'At least one source is required'; end if;
  elsif p_publish then
    raise exception 'Full answer is required for publication';
  end if;

  if p_publish then
    if not private.has_permission('question.publish', 'global', null) then raise exception 'Publication permission required'; end if;
    if asker_id = (select auth.uid()) then raise exception 'Question authors cannot review their own answer'; end if;
    if nullif(trim(coalesce(p_public_question, '')), '') is null then raise exception 'A cleaned public question is required'; end if;
    update public.community_questions set
      status = p_status, sources = p_sources, is_published = true,
      published_question = trim(p_public_question), published_answer_short = response_short,
      published_answer = response_body, reviewer_id = (select auth.uid()), reviewed_at = now(), published_at = now(), resolved_at = now()
    where id = p_question_id;
  else
    update public.community_questions set
      status = p_status,
      resolved_at = case when p_status in ('resolved', 'closed') then now() when p_status = 'reopened' then null else resolved_at end
    where id = p_question_id;
  end if;

  if response_body <> '' then
    insert into public.question_messages (question_id, author_kind, author_id, body, is_internal, answer_short, sources)
    values (p_question_id, 'staff', (select auth.uid()), response_body, false, response_short, p_sources)
    returning id into response_id;
  end if;
  return response_id;
end;
$$;

revoke all on function public.get_question_responders(uuid) from public, anon;
revoke all on function public.assign_question_responder(uuid, uuid, text) from public, anon;
revoke all on function public.submit_question_response(uuid, text, text, text, jsonb, boolean, text) from public, anon;
grant execute on function public.get_question_responders(uuid) to authenticated;
grant execute on function public.assign_question_responder(uuid, uuid, text) to authenticated;
grant execute on function public.submit_question_response(uuid, text, text, text, jsonb, boolean, text) to authenticated;
commit;
