-- Capture poll participation and editorial review outcomes with privacy-minimal metadata.
create or replace function private.audit_poll_response_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  poll_title text;
begin
  select title into poll_title from public.polls where id = new.poll_id;

  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    auth.uid(),
    'poll.response_submitted',
    'poll',
    new.poll_id::text,
    jsonb_build_object(
      'title', coalesce(poll_title,'نظرسنجی'),
      'submitted_at', new.submitted_at,
      'anonymous', true,
      'requires_action', false
    )
  );
  return new;
end;
$function$;
revoke all on function private.audit_poll_response_activity() from public, anon, authenticated;
drop trigger if exists activity_audit_poll_responses on public.poll_responses;
create trigger activity_audit_poll_responses
after insert on public.poll_responses
for each row execute function private.audit_poll_response_activity();

create or replace function private.audit_content_review_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  submission_title text;
begin
  select title into submission_title
  from public.content_submissions
  where id = new.submission_id;

  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    coalesce(auth.uid(),new.reviewer_id),
    'content.reviewed',
    'content_submission',
    new.submission_id::text,
    jsonb_build_object(
      'title',coalesce(submission_title,'محتوا'),
      'stage',new.stage,
      'decision',new.decision,
      'requires_action',false
    )
  );
  return new;
end;
$function$;
revoke all on function private.audit_content_review_activity() from public, anon, authenticated;
drop trigger if exists activity_audit_content_reviews on public.content_reviews;
create trigger activity_audit_content_reviews
after insert on public.content_reviews
for each row execute function private.audit_content_review_activity();

create or replace function private.audit_member_admin_action_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    coalesce(auth.uid(),new.created_by),
    'member.admin_action_created',
    'member_admin_action',
    new.id::text,
    jsonb_build_object(
      'target_user_id',new.user_id,
      'action_type',new.action_type,
      'title',left(coalesce(new.title,''),100),
      'requires_action',false
    )
  );
  return new;
end;
$function$;
revoke all on function private.audit_member_admin_action_activity() from public, anon, authenticated;
drop trigger if exists activity_audit_member_admin_actions on public.member_admin_actions;
create trigger activity_audit_member_admin_actions
after insert on public.member_admin_actions
for each row execute function private.audit_member_admin_action_activity();
