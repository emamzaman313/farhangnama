-- Keep operationally sensitive appointment details out of the public role catalog.
begin;
create table private.role_details (
  role_code text primary key references public.roles(code) on delete cascade,
  duties text not null, limitations text not null, appointment_message text not null,
  updated_at timestamptz not null default now()
);
alter table private.role_details enable row level security;
revoke all on private.role_details from public,anon,authenticated;
grant select on private.role_details to authenticated;
grant all on private.role_details to service_role;
insert into private.role_details(role_code,duties,limitations,appointment_message)
select code,duties,limitations,appointment_message from public.roles
where department_id in ('governance','qa','finance','support','technology','chat')
on conflict(role_code) do update set duties=excluded.duties,limitations=excluded.limitations,appointment_message=excluded.appointment_message,updated_at=now();
update public.roles set
  duties='شرح عمومی ندارد؛ جزئیات وظایف فقط برای مدیر یا صاحب سمت نمایش داده می‌شود.',
  limitations='جزئیات محدود به کاربران مجاز است.',
  appointment_message='پیام انتصاب اختصاصی فقط برای فرد منصوب‌شده و مدیر مجاز نمایش داده می‌شود.'
where department_id in ('governance','qa','finance','support','technology','chat');
create policy "Authorized people read restricted role details" on private.role_details for select to authenticated using (
  private.has_permission('role.view','global',null)
  or exists(select 1 from public.user_role_assignments a where a.user_id=(select auth.uid()) and a.role_code=role_details.role_code and a.status in ('pending_acceptance','active'))
);
comment on table private.role_details is 'Sensitive appointment duties, restrictions, and messages; visible only to authorized admins and the assignee.';
commit;
