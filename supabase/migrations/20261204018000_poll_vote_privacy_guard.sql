-- Ensure poll-response audit events never identify or pseudonymize the voter.
create or replace function private.audit_poll_response_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  poll_title text;
  poll_is_anonymous boolean;
begin
  select title, anonymous
  into poll_title, poll_is_anonymous
  from public.polls
  where id = new.poll_id;

  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    null,
    'poll.response_submitted',
    'poll',
    new.poll_id::text,
    jsonb_build_object(
      'title', coalesce(poll_title,'نظرسنجی'),
      'submitted_at', new.submitted_at,
      'anonymous', coalesce(poll_is_anonymous,true),
      'requires_action', false
    )
  );
  return new;
end;
$function$;
revoke all on function private.audit_poll_response_activity() from public, anon, authenticated;
