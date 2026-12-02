begin;
create function private.guard_poll_publication() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status='active' and (tg_op='INSERT' or old.status is distinct from 'active') then
    if new.approved_by is distinct from auth.uid() or new.approved_at is null then raise exception 'An independent approver is required'; end if;
    if new.created_by=auth.uid() then raise exception 'Poll authors cannot approve their own poll'; end if;
    if not (private.has_permission('poll.approve','global',null) or private.has_permission('poll.approve','department',new.department_id)) then raise exception 'Missing poll approval permission'; end if;
    if not exists(select 1 from public.poll_questions q where q.poll_id=new.id) then raise exception 'A poll requires at least one question'; end if;
    if exists(select 1 from public.poll_questions q where q.poll_id=new.id and q.question_type in ('single','multiple','ranking') and not exists(select 1 from public.poll_options o where o.question_id=q.id)) then raise exception 'Choice questions require options'; end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_poll_publication() from public,anon,authenticated;
create trigger guard_poll_publication before insert or update on public.polls for each row execute function private.guard_poll_publication();
commit;
