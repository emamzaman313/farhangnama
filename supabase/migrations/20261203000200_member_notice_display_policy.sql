alter table public.member_admin_actions
  add column if not exists display_mode text not null default 'opens',
  add column if not exists display_limit integer not null default 1,
  add column if not exists display_count integer not null default 0;

alter table public.member_admin_actions
  add constraint member_admin_actions_display_mode_check check (display_mode in ('opens','days','forever')),
  add constraint member_admin_actions_display_limit_check check (display_limit between 1 and 100),
  add constraint member_admin_actions_display_count_check check (display_count >= 0);

