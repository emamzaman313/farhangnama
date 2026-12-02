begin;

create or replace function private.guard_campaign_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.approved_by is not null or new.approved_at is not null then
      raise exception 'New fundraising campaigns must begin as unapproved drafts';
    end if;
    return new;
  end if;
  if new.created_by is distinct from old.created_by then
    raise exception 'Campaign ownership cannot be changed';
  end if;
  if old.status in ('active','completed','archived') and (
    new.slug is distinct from old.slug or new.title is distinct from old.title or
    new.purpose is distinct from old.purpose or new.target_toman is distinct from old.target_toman
  ) then
    raise exception 'Published campaign details are immutable';
  end if;
  if new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at then
    if new.status <> 'active' or old.status = 'active' then
      raise exception 'Campaign approval records cannot be edited directly';
    end if;
  end if;
  if new.status = 'active' and old.status is distinct from 'active' then
    if auth.uid() is null or auth.uid() = old.created_by then
      raise exception 'Campaign approval must be independent';
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  return new;
end;
$$;

create or replace function private.guard_budget_allocation_approval()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.campaign_id is distinct from old.campaign_id or new.project_id is distinct from old.project_id or
     new.amount_toman is distinct from old.amount_toman or new.description is distinct from old.description or
     new.created_by is distinct from old.created_by then
    raise exception 'Submitted budget allocations are immutable';
  end if;
  if old.approved_by is not null or new.approved_by is null or auth.uid() is null or
     new.approved_by is distinct from auth.uid() or new.approved_by = old.created_by then
    raise exception 'Budget approval must be independent and can only happen once';
  end if;
  new.approved_at := now();
  return new;
end;
$$;

create or replace function private.log_finance_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, reason, before_data, after_data)
  values (
    auth.uid(),
    case when tg_op = 'INSERT' then lower(tg_table_name) || '.created' else lower(tg_table_name) || '.updated' end,
    tg_table_name,
    coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id'),
    coalesce(to_jsonb(new)->>'description', to_jsonb(old)->>'description', to_jsonb(new)->>'title', to_jsonb(old)->>'title'),
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new)
  );
  return new;
end;
$$;

revoke all on function private.guard_campaign_change() from public, anon, authenticated;
revoke all on function private.guard_budget_allocation_approval() from public, anon, authenticated;
revoke all on function private.log_finance_change() from public, anon, authenticated;

create trigger guard_campaign_change before insert or update on public.donation_campaigns
for each row execute function private.guard_campaign_change();
create trigger guard_budget_allocation_approval before update on public.campaign_budget_allocations
for each row execute function private.guard_budget_allocation_approval();
create trigger audit_campaign_changes after insert or update on public.donation_campaigns
for each row execute function private.log_finance_change();
create trigger audit_budget_allocation_changes after insert or update on public.campaign_budget_allocations
for each row execute function private.log_finance_change();
create trigger audit_expense_changes after insert or update on public.expenses
for each row execute function private.log_finance_change();

drop policy if exists "Finance managers manage campaigns" on public.donation_campaigns;
create policy "Finance managers read campaigns" on public.donation_campaigns for select to authenticated
  using (private.has_permission('donation.view_aggregate','global',null));
create policy "Finance managers create campaigns" on public.donation_campaigns for insert to authenticated
  with check (private.has_permission('donation.view_aggregate','global',null) and created_by = (select auth.uid()) and status = 'draft');
create policy "Finance managers update campaigns" on public.donation_campaigns for update to authenticated
  using (private.has_permission('donation.view_aggregate','global',null))
  with check (private.has_permission('donation.view_aggregate','global',null));

create policy "Independent finance officers approve allocations" on public.campaign_budget_allocations for update to authenticated
  using (private.has_permission('transaction.approve','global',null))
  with check (private.has_permission('transaction.approve','global',null) and approved_by = (select auth.uid()) and approved_by is distinct from created_by);

revoke delete on public.donation_campaigns, public.campaign_budget_allocations, public.expenses from anon, authenticated;
grant select, insert, update on public.donation_campaigns, public.campaign_budget_allocations, public.expenses to authenticated;

commit;
