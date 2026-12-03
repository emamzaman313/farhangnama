-- Restore question workbench updates without allowing assigned staff to edit public answers.
begin;

grant update (status, sources, is_published, published_question, published_answer_short, published_answer,
  reviewer_id, reviewed_at, published_at, resolved_at) on public.community_questions to authenticated;

drop policy if exists "Staff read assigned questions" on public.community_questions;
create policy "Staff read assigned questions" on public.community_questions for select to authenticated using (
  (private.has_permission('question.view_assigned','assigned',community_questions.id::text) and exists (
    select 1 from public.question_assignments qa
    where qa.question_id = community_questions.id and qa.assigned_to = (select auth.uid()) and qa.status = 'active'
  )) or private.has_permission('question.assign','global',null)
);

drop policy if exists "Assigned staff update questions" on public.community_questions;
create policy "Assigned staff update questions" on public.community_questions for update to authenticated using (
  private.has_permission('question.assign','global',null) or (
    private.has_permission('question.answer_draft','assigned',community_questions.id::text) and exists (
      select 1 from public.question_assignments qa
      where qa.question_id = community_questions.id and qa.assigned_to = (select auth.uid()) and qa.status = 'active'
    )
  )
) with check (
  private.has_permission('question.assign','global',null) or (
    private.has_permission('question.answer_draft','assigned',community_questions.id::text) and exists (
      select 1 from public.question_assignments qa
      where qa.question_id = community_questions.id and qa.assigned_to = (select auth.uid()) and qa.status = 'active'
    )
  )
);

drop policy if exists "Assigned staff read question messages" on public.question_messages;
create policy "Assigned staff read question messages" on public.question_messages for select to authenticated using (
  (private.has_permission('question.view_assigned','assigned',question_messages.question_id::text) and exists (
    select 1 from public.question_assignments qa
    where qa.question_id = question_messages.question_id and qa.assigned_to = (select auth.uid()) and qa.status = 'active'
  )) or private.has_permission('question.assign','global',null)
);

drop policy if exists "Assigned staff add replies and notes" on public.question_messages;
create policy "Assigned staff add replies and notes" on public.question_messages for insert to authenticated with check (
  author_kind = 'staff' and author_id = (select auth.uid()) and (
    private.has_permission('question.assign','global',null) or (
      private.has_permission('question.answer_draft','assigned',question_messages.question_id::text) and exists (
        select 1 from public.question_assignments qa
        where qa.question_id = question_messages.question_id and qa.assigned_to = (select auth.uid()) and qa.status = 'active'
      )
    )
  )
);

create or replace function private.guard_public_question_release() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  publication_changed boolean;
begin
  publication_changed := tg_op = 'INSERT'
    or new.is_published is distinct from old.is_published
    or new.published_question is distinct from old.published_question
    or new.published_answer_short is distinct from old.published_answer_short
    or new.published_answer is distinct from old.published_answer
    or new.sources is distinct from old.sources
    or new.reviewer_id is distinct from old.reviewer_id
    or new.reviewed_at is distinct from old.reviewed_at
    or new.published_at is distinct from old.published_at;

  if publication_changed then
    if not private.has_permission('question.publish','global',null) then
      raise exception 'Missing publication permission';
    end if;
    if new.is_published then
      if not new.share_consent or new.visibility <> 'public_request' then raise exception 'Public question release requires explicit consent'; end if;
      if new.reviewer_id is distinct from auth.uid() or new.reviewed_at is null then raise exception 'A verified reviewer must approve publication'; end if;
      if new.created_by is not null and new.created_by = new.reviewer_id then raise exception 'Authors cannot approve their own public question'; end if;
      if jsonb_typeof(new.sources) <> 'array' or jsonb_array_length(new.sources) = 0 then raise exception 'A public answer requires at least one source'; end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_public_question_release() from public, anon, authenticated;
commit;
