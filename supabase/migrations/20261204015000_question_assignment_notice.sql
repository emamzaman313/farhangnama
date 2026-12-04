-- Notify the newly assigned responder when a question is delegated.
create or replace function private.notify_question_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  question_title text;
  asker_id uuid;
  enabled boolean := true;
begin
  if new.status <> 'active' or new.assigned_to is null then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.assigned_to is not distinct from new.assigned_to
     and old.status = 'active' then
    return new;
  end if;

  select q.title, q.created_by
  into question_title, asker_id
  from public.community_questions q
  where q.id = new.question_id;

  if question_title is null then
    return new;
  end if;

  select preference.in_app_enabled into enabled
  from public.notification_preferences preference
  where preference.user_id = new.assigned_to
    and preference.notification_type = 'question_assignment';

  if enabled is false then
    return new;
  end if;

  if new.assigned_to = coalesce(new.assigned_by, auth.uid()) then
    return new;
  end if;

  insert into public.notifications (user_id, notification_type, title, body, href)
  values (
    new.assigned_to,
    'question_assignment',
    'یک پروندهٔ تازه به شما ارجاع شد',
    'پروندهٔ «' || left(question_title, 160) || '» برای بررسی و پاسخ‌گویی به شما واگذار شد.',
    '/admin/dialogue'
  );

  return new;
end;
$function$;

revoke all on function private.notify_question_assignment() from public, anon, authenticated;
drop trigger if exists notify_question_assignment on public.question_assignments;
create trigger notify_question_assignment
after insert or update on public.question_assignments
for each row execute function private.notify_question_assignment();
