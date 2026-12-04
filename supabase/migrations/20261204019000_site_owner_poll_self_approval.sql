create or replace function private.guard_poll_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status='active' and (tg_op='INSERT' or old.status is distinct from 'active') then
    if not exists(select 1 from public.poll_questions q where q.poll_id=new.id) then
      raise exception 'A poll requires at least one question';
    end if;
    if exists(
      select 1 from public.poll_questions q
      where q.poll_id=new.id
        and q.question_type in ('single','multiple','ranking')
        and not exists(select 1 from public.poll_options o where o.question_id=q.id)
    ) then
      raise exception 'Choice questions require options';
    end if;

    -- The site owner may publish their own poll without an independent review.
    if private.is_site_superadmin() then
      if new.approved_by is null then new.approved_by := auth.uid(); end if;
      if new.approved_at is null then new.approved_at := now(); end if;
    else
      if new.approved_by is distinct from auth.uid() or new.approved_at is null then
        raise exception 'An independent approver is required';
      end if;
      if new.created_by=auth.uid() then
        raise exception 'Poll authors cannot approve their own poll';
      end if;
      if not (private.has_permission('poll.approve','global',null) or private.has_permission('poll.approve','department',new.department_id)) then
        raise exception 'Missing poll approval permission';
      end if;
    end if;
  end if;
  return new;
end;
$function$;

create or replace function private.guard_poll_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if not private.is_site_superadmin() then
    if old.status in ('approved','active','closed','archived','rejected') and auth.uid() = old.created_by then
      raise exception 'A poll cannot be edited by its creator after review';
    end if;
    if new.status = 'rejected' and old.status is distinct from 'rejected' then
      if new.created_by = auth.uid() then
        raise exception 'Poll authors cannot reject their own poll';
      end if;
      if not (private.has_permission('poll.approve','global',null) or private.has_permission('poll.approve','department',new.department_id)) then
        raise exception 'Missing poll approval permission';
      end if;
    end if;
  end if;
  if new.created_by is distinct from old.created_by then
    raise exception 'Poll ownership cannot be changed';
  end if;
  return new;
end;
$function$;
