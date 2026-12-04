-- CultureNama live activity center: additive audit coverage and poll rejection state.
-- Existing audit_logs and RLS policy are reused; no user data is removed.

alter table public.polls drop constraint if exists polls_status_check;
alter table public.polls
  add constraint polls_status_check
  check (status = any (array['draft','pending_review','approved','active','closed','archived','rejected']::text[]));

create or replace function private.guard_poll_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if old.status in ('approved','active','closed','archived','rejected') and auth.uid() = old.created_by then
    raise exception 'A poll cannot be edited by its creator after review';
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'Poll ownership cannot be changed';
  end if;

  if new.status = 'rejected' and old.status is distinct from 'rejected' then
    if new.created_by = auth.uid() then
      raise exception 'Poll authors cannot reject their own poll';
    end if;
    if not (
      private.has_permission('poll.approve','global',null)
      or private.has_permission('poll.approve','department',new.department_id)
    ) then
      raise exception 'Missing poll approval permission';
    end if;
  end if;

  return new;
end;
$function$;

create or replace function public.can_view_activity_center()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select coalesce(private.has_permission('audit_log.view','global',null), false);
$function$;

revoke all on function public.can_view_activity_center() from public, anon;
grant execute on function public.can_view_activity_center() to authenticated;
grant select on public.audit_logs to authenticated;

create or replace function private.write_activity_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_new jsonb := null;
  v_old jsonb := null;
  v_actor uuid := auth.uid();
  v_action text;
  v_resource text := tg_table_name;
  v_id text;
  v_meta jsonb := '{}'::jsonb;
  v_requires_action boolean := false;
begin
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;

  if tg_table_name = 'profiles' then
    if tg_op <> 'INSERT' then
      if tg_op = 'DELETE' then return old; else return new; end if;
    end if;
    v_action := 'member.joined';
    v_resource := 'member';
    v_id := v_new->>'id';
    v_actor := coalesce(v_actor, nullif(v_new->>'id','')::uuid);
    v_meta := jsonb_build_object('display_name', coalesce(v_new->>'display_name','عضو تازه'), 'requires_action', false);

  elsif tg_table_name = 'posts' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'story';
    if tg_op = 'INSERT' then v_action := 'story.created';
    elsif tg_op = 'DELETE' then v_action := 'story.deleted';
    elsif (v_new->>'published') is distinct from (v_old->>'published') then v_action := 'story.visibility_changed';
    else v_action := 'story.updated'; end if;
    v_meta := jsonb_build_object(
      'title', coalesce(v_new->>'title',v_old->>'title','روایت'),
      'published', coalesce((v_new->>'published')::boolean,(v_old->>'published')::boolean,false),
      'media_type', coalesce(v_new->>'media_type',v_old->>'media_type'),
      'author_id', coalesce(v_new->>'author_id',v_old->>'author_id'),
      'requires_action', coalesce((v_new->>'published')::boolean,false) = false and tg_op <> 'DELETE'
    );

  elsif tg_table_name = 'comments' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'comment';
    if tg_op = 'INSERT' then v_action := 'comment.created';
    elsif tg_op = 'DELETE' then v_action := 'comment.deleted';
    elsif (v_new->>'visible') is distinct from (v_old->>'visible') then v_action := 'comment.moderated';
    else v_action := 'comment.edited'; end if;
    v_requires_action := tg_op <> 'DELETE' and coalesce((v_new->>'visible')::boolean,false) = false;
    v_meta := jsonb_build_object(
      'post_id', coalesce(v_new->>'post_id',v_old->>'post_id'),
      'excerpt', left(coalesce(v_new->>'content',v_old->>'content',''),180),
      'visible', coalesce((v_new->>'visible')::boolean,false),
      'requires_action', v_requires_action
    );

  elsif tg_table_name = 'post_reactions' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'reaction';
    if tg_op = 'INSERT' then v_action := 'reaction.added';
    elsif tg_op = 'DELETE' then v_action := 'reaction.removed';
    else v_action := 'reaction.changed'; end if;
    v_meta := jsonb_build_object(
      'post_id', coalesce(v_new->>'post_id',v_old->>'post_id'),
      'reaction_type', coalesce(v_new->>'reaction_type',v_old->>'reaction_type'),
      'user_id', coalesce(v_new->>'user_id',v_old->>'user_id'),
      'requires_action', false
    );

  elsif tg_table_name = 'polls' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'poll';
    if tg_op = 'INSERT' then v_action := 'poll.created';
    elsif (v_new->>'status') is distinct from (v_old->>'status') then v_action := 'poll.status_changed';
    else v_action := 'poll.updated'; end if;
    v_requires_action := tg_op <> 'DELETE' and v_new->>'status' = 'pending_review';
    v_meta := jsonb_build_object(
      'title', coalesce(v_new->>'title',v_old->>'title','نظرسنجی'),
      'status', coalesce(v_new->>'status',v_old->>'status'),
      'created_by', coalesce(v_new->>'created_by',v_old->>'created_by'),
      'department_id', coalesce(v_new->>'department_id',v_old->>'department_id'),
      'requires_action', v_requires_action
    );

  elsif tg_table_name = 'community_questions' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'community_question';
    if tg_op = 'INSERT' then v_action := 'question.received';
    elsif (v_new->>'status') is distinct from (v_old->>'status') then v_action := 'question.status_changed';
    else v_action := 'question.updated'; end if;
    v_requires_action := tg_op <> 'DELETE' and coalesce(v_new->>'status','received') not in ('answered','resolved','closed','spam');
    v_meta := jsonb_build_object(
      'title', coalesce(v_new->>'title',v_old->>'title','پرسش تازه'),
      'status', coalesce(v_new->>'status',v_old->>'status'),
      'visibility', coalesce(v_new->>'visibility',v_old->>'visibility'),
      'created_by', coalesce(v_new->>'created_by',v_old->>'created_by'),
      'requires_action', v_requires_action
    );

  elsif tg_table_name = 'content_submissions' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'content_submission';
    if tg_op = 'INSERT' then v_action := 'content.created';
    elsif (v_new->>'status') is distinct from (v_old->>'status') then v_action := 'content.status_changed';
    else v_action := 'content.updated'; end if;
    v_requires_action := tg_op <> 'DELETE' and coalesce(v_new->>'status','draft') in ('submitted','editing','source_check','specialist_review','approved');
    v_meta := jsonb_build_object(
      'title', coalesce(v_new->>'title',v_old->>'title','محتوا'),
      'content_type', coalesce(v_new->>'content_type',v_old->>'content_type'),
      'status', coalesce(v_new->>'status',v_old->>'status'),
      'author_id', coalesce(v_new->>'author_id',v_old->>'author_id'),
      'requires_action', v_requires_action
    );

  elsif tg_table_name = 'support_tickets' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'support_ticket';
    if tg_op = 'INSERT' then v_action := 'ticket.created';
    elsif (v_new->>'status') is distinct from (v_old->>'status') then v_action := 'ticket.status_changed';
    else v_action := 'ticket.updated'; end if;
    v_requires_action := tg_op <> 'DELETE' and coalesce(v_new->>'status','received') not in ('closed','resolved');
    v_meta := jsonb_build_object(
      'subject', coalesce(v_new->>'subject',v_old->>'subject','درخواست پشتیبانی'),
      'category', coalesce(v_new->>'category',v_old->>'category'),
      'priority', coalesce(v_new->>'priority',v_old->>'priority'),
      'status', coalesce(v_new->>'status',v_old->>'status'),
      'assigned_to', coalesce(v_new->>'assigned_to',v_old->>'assigned_to'),
      'requires_action', v_requires_action
    );

  elsif tg_table_name = 'support_requests' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'support_request';
    if tg_op = 'INSERT' then v_action := 'support.requested';
    elsif (v_new->>'payment_status') is distinct from (v_old->>'payment_status') then v_action := 'support.status_changed';
    else v_action := 'support.updated'; end if;
    v_requires_action := tg_op <> 'DELETE' and coalesce(v_new->>'payment_status','awaiting_transfer') not in ('confirmed','rejected');
    v_meta := jsonb_build_object(
      'amount_toman', coalesce(v_new->>'amount_toman',v_old->>'amount_toman'),
      'payment_status', coalesce(v_new->>'payment_status',v_old->>'payment_status'),
      'requires_action', v_requires_action
    );

  elsif tg_table_name = 'project_members' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'project_member';
    if tg_op = 'INSERT' then v_action := 'project.member_requested';
    else v_action := 'project.member_status_changed'; end if;
    v_meta := jsonb_build_object(
      'project_id', coalesce(v_new->>'project_id',v_old->>'project_id'),
      'user_id', coalesce(v_new->>'user_id',v_old->>'user_id'),
      'status', coalesce(v_new->>'status',v_old->>'status'),
      'requires_action', tg_op <> 'DELETE' and coalesce(v_new->>'status','requested') = 'requested'
    );

  elsif tg_table_name = 'project_tasks' then
    v_id := coalesce(v_new->>'id', v_old->>'id');
    v_resource := 'project_task';
    if tg_op = 'INSERT' then v_action := 'project.task_created';
    elsif (v_new->>'status') is distinct from (v_old->>'status') then v_action := 'project.task_status_changed';
    else v_action := 'project.task_updated'; end if;
    v_meta := jsonb_build_object(
      'project_id', coalesce(v_new->>'project_id',v_old->>'project_id'),
      'title', coalesce(v_new->>'title',v_old->>'title','وظیفهٔ پروژه'),
      'assigned_to', coalesce(v_new->>'assigned_to',v_old->>'assigned_to'),
      'status', coalesce(v_new->>'status',v_old->>'status'),
      'requires_action', false
    );

  else
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if v_actor is null then
    v_actor := coalesce(
      nullif(coalesce(v_new->>'created_by',v_old->>'created_by'),'')::uuid,
      nullif(coalesce(v_new->>'author_id',v_old->>'author_id'),'')::uuid,
      nullif(coalesce(v_new->>'user_id',v_old->>'user_id'),'')::uuid
    );
  end if;

  insert into public.audit_logs (actor_id, action, resource_type, resource_id, before_data, after_data, metadata)
  values (
    v_actor,
    v_action,
    v_resource,
    v_id,
    case when tg_op = 'UPDATE' then jsonb_build_object('status',v_old->>'status','published',v_old->>'published','visible',v_old->>'visible') else null end,
    case when tg_op = 'DELETE' then null else jsonb_build_object('status',v_new->>'status','published',v_new->>'published','visible',v_new->>'visible') end,
    v_meta
  );

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$function$;

revoke all on function private.write_activity_audit() from public, anon, authenticated;

drop trigger if exists activity_audit_profiles on public.profiles;
create trigger activity_audit_profiles after insert on public.profiles
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_posts on public.posts;
create trigger activity_audit_posts after insert or update or delete on public.posts
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_comments on public.comments;
create trigger activity_audit_comments after insert or update or delete on public.comments
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_reactions on public.post_reactions;
create trigger activity_audit_reactions after insert or update or delete on public.post_reactions
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_polls on public.polls;
create trigger activity_audit_polls after insert or update or delete on public.polls
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_questions on public.community_questions;
create trigger activity_audit_questions after insert or update or delete on public.community_questions
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_content_submissions on public.content_submissions;
create trigger activity_audit_content_submissions after insert or update or delete on public.content_submissions
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_support_tickets on public.support_tickets;
create trigger activity_audit_support_tickets after insert or update or delete on public.support_tickets
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_support_requests on public.support_requests;
create trigger activity_audit_support_requests after insert or update or delete on public.support_requests
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_project_members on public.project_members;
create trigger activity_audit_project_members after insert or update or delete on public.project_members
for each row execute function private.write_activity_audit();

drop trigger if exists activity_audit_project_tasks on public.project_tasks;
create trigger activity_audit_project_tasks after insert or update or delete on public.project_tasks
for each row execute function private.write_activity_audit();

do $publication$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'audit_logs'
  ) then
    alter publication supabase_realtime add table public.audit_logs;
  end if;
end;
$publication$;
