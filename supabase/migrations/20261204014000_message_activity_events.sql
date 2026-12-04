-- Audit message activity without copying private message bodies into admin logs.
create or replace function private.audit_support_message_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    coalesce(auth.uid(), new.author_id),
    'support.message_added',
    'support_ticket',
    new.ticket_id::text,
    jsonb_build_object('message_id',new.id,'is_staff',new.is_staff,'body_length',char_length(coalesce(new.body,'')),'requires_action',false)
  );
  return new;
end;
$function$;
revoke all on function private.audit_support_message_activity() from public, anon, authenticated;
drop trigger if exists activity_audit_support_messages on public.support_messages;
create trigger activity_audit_support_messages after insert on public.support_messages
for each row execute function private.audit_support_message_activity();

create or replace function private.audit_chat_message_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    coalesce(auth.uid(), new.author_id),
    'chat.message_added',
    'chat_session',
    new.session_id::text,
    jsonb_build_object('message_id',new.id,'author_kind',new.author_kind,'is_internal',new.is_internal,'body_length',char_length(coalesce(new.body,'')),'requires_action',false)
  );
  return new;
end;
$function$;
revoke all on function private.audit_chat_message_activity() from public, anon, authenticated;
drop trigger if exists activity_audit_chat_messages on public.chat_messages;
create trigger activity_audit_chat_messages after insert on public.chat_messages
for each row execute function private.audit_chat_message_activity();

create or replace function private.audit_chat_session_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  event_action text;
begin
  if tg_op = 'INSERT' then
    event_action := 'chat.session_created';
  elsif new.assigned_to is distinct from old.assigned_to then
    event_action := 'chat.session_assigned';
  elsif new.status is distinct from old.status then
    event_action := 'chat.session_status_changed';
  else
    return new;
  end if;

  insert into public.audit_logs (actor_id, action, resource_type, resource_id, before_data, after_data, metadata)
  values (
    coalesce(auth.uid(), new.user_id),
    event_action,
    'chat_session',
    new.id::text,
    case when tg_op = 'UPDATE' then jsonb_build_object('status',old.status,'assigned_to',old.assigned_to) else null end,
    jsonb_build_object('status',new.status,'assigned_to',new.assigned_to),
    jsonb_build_object('topic',left(coalesce(new.topic,''),120),'requires_action',new.status not in ('closed','resolved'))
  );
  return new;
end;
$function$;
revoke all on function private.audit_chat_session_activity() from public, anon, authenticated;
drop trigger if exists activity_audit_chat_sessions on public.chat_sessions;
create trigger activity_audit_chat_sessions after insert or update on public.chat_sessions
for each row execute function private.audit_chat_session_activity();

-- Reactions are keyed by user_id + post_id (not by an id column); point the log at the post.
create or replace function private.audit_post_reaction_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
  values (
    coalesce(auth.uid(),case when tg_op='DELETE' then old.user_id else new.user_id end),
    case when tg_op='INSERT' then 'reaction.added' when tg_op='DELETE' then 'reaction.removed' else 'reaction.changed' end,
    'reaction',
    case when tg_op='DELETE' then old.post_id::text else new.post_id::text end,
    jsonb_build_object(
      'post_id',case when tg_op='DELETE' then old.post_id else new.post_id end,
      'reaction_type',case when tg_op='DELETE' then old.reaction_type else new.reaction_type end,
      'user_id',case when tg_op='DELETE' then old.user_id else new.user_id end,
      'requires_action',false
    )
  );
  if tg_op='DELETE' then return old; else return new; end if;
end;
$function$;
revoke all on function private.audit_post_reaction_activity() from public, anon, authenticated;
drop trigger if exists activity_audit_reactions on public.post_reactions;
create trigger activity_audit_reactions after insert or update or delete on public.post_reactions
for each row execute function private.audit_post_reaction_activity();
