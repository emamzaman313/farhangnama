-- Enforce consent, source, permission, and independent review requirements in the database.
begin;
create function private.guard_public_question_release() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_published and (tg_op='INSERT' or not old.is_published) then
    if not new.share_consent or new.visibility <> 'public_request' then raise exception 'Public question release requires explicit consent'; end if;
    if new.reviewer_id is distinct from auth.uid() or new.reviewed_at is null then raise exception 'A verified reviewer must approve publication'; end if;
    if new.created_by is not null and new.created_by=new.reviewer_id then raise exception 'Authors cannot approve their own public question'; end if;
    if jsonb_array_length(new.sources)=0 then raise exception 'A public answer requires at least one source'; end if;
    if not private.has_permission('question.publish','global',null) then raise exception 'Missing publication permission'; end if;
  end if;
  return new;
end;
$$;
create function private.guard_public_faq_release() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.published and (tg_op='INSERT' or not old.published) then
    if new.review_status <> 'approved' or new.reviewed_by is distinct from auth.uid() or new.reviewed_at is null then raise exception 'A verified reviewer must approve a FAQ'; end if;
    if new.created_by is not null and new.created_by=new.reviewed_by then raise exception 'Authors cannot approve their own FAQ'; end if;
    if jsonb_array_length(new.sources)=0 then raise exception 'A public FAQ requires at least one source'; end if;
    if not private.has_permission('faq.manage','global',null) then raise exception 'Missing FAQ publication permission'; end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_public_question_release() from public,anon,authenticated;
revoke all on function private.guard_public_faq_release() from public,anon,authenticated;
create trigger guard_public_question_release before insert or update on public.community_questions for each row execute function private.guard_public_question_release();
create trigger guard_public_faq_release before insert or update on public.faq_entries for each row execute function private.guard_public_faq_release();
create policy "Authorized question publishers release consented questions" on public.community_questions for update to authenticated
  using (private.has_permission('question.publish','global',null))
  with check (private.has_permission('question.publish','global',null));
commit;
