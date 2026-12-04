-- Record question answers in the central audit stream without copying private answer text.
create or replace function private.audit_question_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    new.author_id,
    case when new.author_kind = 'staff' then 'question.response_added' else 'question.message_added' end,
    'community_question',
    new.question_id::text,
    jsonb_build_object(
      'message_id', new.id,
      'author_kind', new.author_kind,
      'is_internal', new.is_internal,
      'requires_action', false
    )
  );
  return new;
end;
$function$;

revoke all on function private.audit_question_message() from public, anon, authenticated;
drop trigger if exists activity_audit_question_messages on public.question_messages;
create trigger activity_audit_question_messages
after insert on public.question_messages
for each row execute function private.audit_question_message();
