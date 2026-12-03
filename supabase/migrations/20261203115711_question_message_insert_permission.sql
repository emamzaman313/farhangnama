-- Staff may insert only the fields needed for a private answer; RLS still checks the role and assignment.
grant insert (question_id, author_kind, author_id, body, is_internal)
  on public.question_messages to authenticated;
