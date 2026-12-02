-- Additive foundation for organizational roles and anonymous Q&A.
-- Existing profiles, comments, posts and support requests are retained.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

create table public.departments (
  id text primary key, title text not null, sort_order smallint not null unique,
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.departments (id, title, sort_order) values
  ('governance', 'مدیریت عالی و حاکمیتی', 1), ('culture', 'تولید و انتشار محتوای فرهنگی', 2),
  ('qa', 'پرسش و پاسخ', 3), ('community', 'جامعه و نظرسنجی', 4), ('finance', 'مالی و کمک‌های مردمی', 5),
  ('support', 'پشتیبانی و خدمات اعضا', 6), ('technology', 'فناوری و امنیت', 7), ('chat', 'عملیات گفت‌وگو', 8)
on conflict (id) do update set title = excluded.title, sort_order = excluded.sort_order;

create table public.roles (
  code text primary key check (code ~ '^role_[0-9]{2}$'),
  ordinal smallint not null unique check (ordinal between 1 and 63),
  name text not null, department_id text not null references public.departments (id),
  symbol text not null, badge_label text not null, duties text not null, limitations text not null default '',
  appointment_message text not null, is_system boolean not null default true, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.permissions (
  code text primary key, resource text not null, action text not null, description text not null default '',
  created_at timestamptz not null default now(), unique (resource, action)
);
create table public.role_permissions (
  role_code text not null references public.roles (code) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  scope_type text not null check (scope_type in ('own', 'assigned', 'department', 'project', 'global')),
  restrictions jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
  primary key (role_code, permission_code, scope_type)
);
create table public.user_role_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  role_code text not null references public.roles (code) on delete restrict,
  scope_type text not null check (scope_type in ('own', 'assigned', 'department', 'project', 'global')),
  scope_id text,
  is_primary boolean not null default false,
  status text not null default 'pending_acceptance'
    check (status in ('pending_approval', 'pending_acceptance', 'active', 'suspended', 'ended', 'cancelled', 'rejected')),
  reason text not null, assigned_by uuid not null references auth.users (id) on delete restrict,
  starts_at timestamptz not null default now(), ends_at timestamptz, accepted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check ((scope_type in ('department', 'project')) = (scope_id is not null))
);
create index user_role_assignments_user_status_idx on public.user_role_assignments (user_id, status, starts_at, ends_at);
create index user_role_assignments_scope_idx on public.user_role_assignments (scope_type, scope_id, status);
create unique index user_role_assignments_one_primary_idx on public.user_role_assignments (user_id)
  where is_primary and status in ('pending_approval', 'pending_acceptance', 'active');
create table public.role_assignment_approvals (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.user_role_assignments (id) on delete restrict,
  approver_id uuid not null references auth.users (id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected')),
  reason text not null, created_at timestamptz not null default now(), unique (assignment_id, approver_id)
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null, action text not null,
  resource_type text not null, resource_id text, reason text, before_data jsonb, after_data jsonb,
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index audit_logs_resource_created_idx on public.audit_logs (resource_type, resource_id, created_at desc);
create index audit_logs_actor_created_idx on public.audit_logs (actor_id, created_at desc);

create table public.question_categories (
  id text primary key, title text not null, sort_order smallint not null unique,
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.question_categories (id, title, sort_order) values
  ('religious-foundations', 'مبانی دینی حجاب', 1), ('philosophy', 'فلسفه و حکمت پوشش', 2),
  ('scripture', 'قرآن و روایات', 3), ('jurisprudence', 'فقه و احکام شرعی', 4),
  ('ethics', 'دل پاک، اخلاق و ظاهر', 5), ('women-rights', 'حجاب و حقوق زنان', 6),
  ('coercion', 'حجاب و اجبار', 7), ('chastity', 'عفاف و مسئولیت مردان', 8),
  ('objections', 'شبهات و اعتراض‌های رایج', 9), ('history-culture', 'تاریخ و فرهنگ پوشش', 10),
  ('diverse-views', 'اختلاف دیدگاه‌های فقهی', 11), ('open-questions', 'پرسش‌های آزاد', 12)
on conflict (id) do update set title = excluded.title, sort_order = excluded.sort_order;

create table public.community_questions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 4 and 180),
  body text not null check (char_length(body) between 10 and 8000),
  category_id text references public.question_categories (id) on delete set null,
  visibility text not null default 'private' check (visibility in ('private', 'public_request')),
  share_consent boolean not null default false,
  status text not null default 'received' check (status in (
    'received', 'triage', 'categorized', 'assigned', 'researching', 'awaiting_specialist',
    'reviewing', 'answer_ready', 'answered', 'awaiting_user', 'needs_clarification',
    'reopened', 'resolved', 'closed', 'spam'
  )),
  created_by uuid references auth.users (id) on delete set null,
  is_published boolean not null default false,
  published_question text, published_answer_short text, published_answer text,
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  reviewer_id uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz, published_at timestamptz, resolved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (not is_published or (visibility = 'public_request' and share_consent and published_question is not null and published_answer_short is not null and reviewed_at is not null))
);
create index community_questions_status_created_idx on public.community_questions (status, created_at);
create index community_questions_category_status_idx on public.community_questions (category_id, status, created_at desc);
create index community_questions_published_idx on public.community_questions (published_at desc) where is_published;
create table public.question_messages (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.community_questions (id) on delete cascade,
  author_kind text not null check (author_kind in ('guest', 'member', 'staff', 'system')),
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 8000),
  is_internal boolean not null default false, created_at timestamptz not null default now(),
  check ((author_kind in ('member', 'staff') and author_id is not null) or (author_kind in ('guest', 'system') and author_id is null))
);
create index question_messages_question_created_idx on public.question_messages (question_id, created_at);
create table public.question_assignments (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.community_questions (id) on delete cascade,
  assigned_to uuid not null references auth.users (id) on delete restrict,
  assigned_by uuid not null references auth.users (id) on delete restrict,
  assignment_kind text not null default 'primary' check (assignment_kind in ('primary', 'specialist', 'reviewer')),
  due_at timestamptz, status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index question_assignments_user_status_idx on public.question_assignments (assigned_to, status, created_at desc);
create unique index question_assignments_active_unique_idx on public.question_assignments (question_id, assigned_to, assignment_kind) where status = 'active';
create table public.faq_entries (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 4 and 600),
  answer_short text not null check (char_length(answer_short) between 1 and 1200),
  answer text not null check (char_length(answer) between 1 and 20000),
  category_id text references public.question_categories (id) on delete set null,
  related_questions uuid[] not null default '{}',
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  review_status text not null default 'draft' check (review_status in ('draft', 'pending_review', 'approved', 'needs_revision', 'archived')),
  reviewed_by uuid references auth.users (id) on delete set null, reviewed_at timestamptz, last_reviewed_at timestamptz,
  published boolean not null default false, published_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (not published or (review_status = 'approved' and reviewed_by is not null and reviewed_at is not null))
);
create index faq_entries_public_category_idx on public.faq_entries (category_id, published_at desc) where published and review_status = 'approved';
create table public.quick_reply_templates (
  id uuid primary key default gen_random_uuid(), title text not null, category text not null,
  body text not null check (char_length(body) between 1 and 5000),
  visibility text not null default 'personal' check (visibility in ('personal', 'shared')),
  status text not null default 'draft' check (status in ('draft', 'pending_review', 'approved', 'deprecated')),
  version integer not null default 1 check (version > 0),
  created_by uuid not null references auth.users (id) on delete restrict,
  reviewed_by uuid references auth.users (id) on delete set null, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade,
  notification_type text not null, title text not null, body text not null default '', href text,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create table public.notification_preferences (
  user_id uuid not null references auth.users (id) on delete cascade, notification_type text not null,
  in_app_enabled boolean not null default true, email_enabled boolean not null default false,
  sms_enabled boolean not null default false, updated_at timestamptz not null default now(),
  primary key (user_id, notification_type)
);
create table public.consent_records (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users (id) on delete set null,
  anonymous_session_hash text, consent_type text not null, granted boolean not null,
  policy_version text not null, recorded_at timestamptz not null default now(),
  check ((user_id is null) <> (anonymous_session_hash is null))
);
create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete restrict,
  request_type text not null check (request_type in ('access', 'correction', 'delete', 'anonymize')),
  status text not null default 'received' check (status in ('received', 'reviewing', 'completed', 'rejected')),
  details text not null default '', completed_by uuid references auth.users (id) on delete set null,
  completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.question_private_tokens (
  question_id uuid primary key references public.community_questions (id) on delete cascade,
  token_hash text not null unique, created_at timestamptz not null default now(),
  last_used_at timestamptz, revoked_at timestamptz
);
create table private.question_rate_limits (
  key_hash text primary key, action text not null check (action in ('create', 'lookup', 'reply')),
  window_started_at timestamptz not null, request_count integer not null default 1 check (request_count > 0),
  updated_at timestamptz not null default now()
);
revoke all on all tables in schema private from public, anon, authenticated;
grant all on all tables in schema private to service_role;

create function public.consume_question_rate_limit(p_key_hash text, p_action text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare allowed boolean;
begin
  insert into private.question_rate_limits (key_hash, action, window_started_at, request_count)
  values (p_key_hash, p_action, now(), 1)
  on conflict (key_hash) do update
    set action = excluded.action,
        window_started_at = case when private.question_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds) then now() else private.question_rate_limits.window_started_at end,
        request_count = case when private.question_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds) then 1 else private.question_rate_limits.request_count + 1 end,
        updated_at = now();
  select request_count <= p_limit into allowed from private.question_rate_limits where key_hash = p_key_hash;
  delete from private.question_rate_limits where updated_at < now() - interval '48 hours';
  return coalesce(allowed, false);
end;
$$;
revoke all on function public.consume_question_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_question_rate_limit(text, text, integer, integer) to service_role;

create function private.has_permission(p_permission_code text, p_scope_type text default 'global', p_scope_id text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role = 'admin')
    or exists (
      select 1 from public.user_role_assignments ua
      join public.role_permissions rp on rp.role_code = ua.role_code
      join public.permissions p on p.code = rp.permission_code
      where ua.user_id = (select auth.uid()) and ua.status = 'active'
        and ua.starts_at <= now() and (ua.ends_at is null or ua.ends_at > now())
        and p.code = p_permission_code
        and (rp.scope_type = 'global' or (rp.scope_type = p_scope_type and (p_scope_type not in ('department','project') or ua.scope_id = p_scope_id)))
        and (ua.scope_type = rp.scope_type or ua.scope_type = 'global')
    )
  );
$$;
revoke all on function private.has_permission(text, text, text) from public, anon;
grant execute on function private.has_permission(text, text, text) to authenticated;

create function private.set_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function private.set_updated_at() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['departments','roles','user_role_assignments','question_categories','community_questions','question_assignments','faq_entries','quick_reply_templates','notification_preferences','privacy_requests'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
  end loop;
end $$;

insert into public.permissions (code, resource, action)
select resource || '.' || action, resource, action
from unnest(array['article','project','question','answer','chat','faq','poll','comment','donation','transaction','ticket','user','role','notification','media','report','setting','audit_log']::text[]) as resources(resource)
cross join unnest(array['view','create','edit_own','edit_assigned','edit_department','edit_all','submit','review','approve','publish','archive','restore','soft_delete','assign','manage_team','export','audit','refund_request','refund_approve','role_assign','role_revoke','settings_manage']::text[]) as actions(action)
on conflict do nothing;
insert into public.permissions (code, resource, action, description) values
  ('question.view_assigned','question','view_assigned','مشاهدهٔ سؤال ارجاع‌شده'),
  ('question.view_private','question','view_private','مشاهدهٔ پروندهٔ خصوصی تخصیص‌یافته'),
  ('question.answer_draft','question','answer_draft','ثبت پیش‌نویس پاسخ'),
  ('question.approve_specialist','question','approve_specialist','بازبینی تخصصی پاسخ'),
  ('question.publish_private','question','publish_private','ارسال پاسخ به پروندهٔ خصوصی'),
  ('question.assign','question','assign','ارجاع پرسش در محدودهٔ مجاز'),
  ('chat.reply_assigned','chat','reply_assigned','پاسخ به چت تخصیص‌یافته'),
  ('chat.transfer','chat','transfer','انتقال مکالمه'),
  ('chat.internal_note','chat','internal_note','ثبت یادداشت داخلی'),
  ('chat.moderate','chat','moderate','رسیدگی مستند به گزارش تخلف'),
  ('faq.manage','faq','manage','مدیریت بانک پاسخ‌ها'),
  ('poll.approve','poll','approve','تأیید نظرسنجی'),
  ('poll.results_aggregate','poll','results_aggregate','مشاهدهٔ نتایج تجمیعی'),
  ('donation.view_aggregate','donation','view_aggregate','مشاهدهٔ ارقام تجمیعی کمک‌ها'),
  ('donation.view_identifiable','donation','view_identifiable','مشاهدهٔ حداقل دادهٔ هویتی مالی'),
  ('transaction.reconcile','transaction','reconcile','تطبیق تراکنش'),
  ('support.ticket_assigned','ticket','ticket_assigned','دسترسی به تیکت تخصیص‌یافته'),
  ('user.profile_limited','user','profile_limited','مشاهدهٔ حداقل اطلاعات پروفایل'),
  ('role.assign_scoped','role','assign_scoped','انتصاب نقش در محدودهٔ مجاز'),
  ('role.manage_custom','role','manage_custom','مدیریت نقش سفارشی'),
  ('audit.view','audit_log','view','مشاهدهٔ سوابق مجاز')
on conflict do nothing;

do $$
declare t text;
begin
  foreach t in array array['departments','roles','permissions','role_permissions','user_role_assignments','role_assignment_approvals','audit_logs','question_categories','community_questions','question_messages','question_assignments','faq_entries','quick_reply_templates','notifications','notification_preferences','consent_records','privacy_requests','question_private_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on public.departments, public.roles, public.permissions, public.role_permissions, public.user_role_assignments,
  public.role_assignment_approvals, public.audit_logs, public.question_categories, public.community_questions,
  public.question_messages, public.question_assignments, public.faq_entries, public.quick_reply_templates,
  public.notifications, public.notification_preferences, public.consent_records, public.privacy_requests,
  public.question_private_tokens from public, anon, authenticated;
grant select on public.departments, public.roles, public.permissions, public.question_categories, public.faq_entries to anon, authenticated;
grant select, insert, update, delete on public.departments, public.roles, public.role_permissions,
  public.role_assignment_approvals, public.question_categories, public.faq_entries to authenticated;
grant select, insert on public.user_role_assignments to authenticated;
grant update (status, accepted_at, ends_at) on public.user_role_assignments to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.community_questions, public.question_messages, public.question_assignments to authenticated;
grant insert on public.question_messages to authenticated;
grant insert, update, delete on public.question_assignments, public.quick_reply_templates to authenticated;
grant select, insert, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, update, delete on public.notification_preferences, public.consent_records, public.privacy_requests to authenticated;
grant all on public.departments, public.roles, public.permissions, public.role_permissions, public.user_role_assignments, public.role_assignment_approvals, public.audit_logs,
  public.question_categories, public.community_questions, public.question_messages, public.question_assignments, public.faq_entries, public.quick_reply_templates,
  public.notifications, public.notification_preferences, public.consent_records, public.privacy_requests, public.question_private_tokens to service_role;
create policy "Departments are readable" on public.departments for select to anon, authenticated using (active or private.has_permission('role.view','global',null));
create policy "Roles are readable" on public.roles for select to anon, authenticated using (active or private.has_permission('role.view','global',null));
create policy "Admins manage departments" on public.departments for all to authenticated using (private.has_permission('setting.settings_manage','global',null)) with check (private.has_permission('setting.settings_manage','global',null));
create policy "Admins manage roles" on public.roles for all to authenticated using (private.has_permission('role.role_assign','global',null)) with check (private.has_permission('role.role_assign','global',null));
create policy "Permission catalog is readable" on public.permissions for select to anon, authenticated using (true);
create policy "Admins manage permission mappings" on public.role_permissions for all to authenticated using (private.has_permission('role.role_assign','global',null)) with check (private.has_permission('role.role_assign','global',null));
create policy "Users and admins can read assignments" on public.user_role_assignments for select to authenticated using (user_id = (select auth.uid()) or private.has_permission('role.role_assign','global',null));
create policy "Admins create role assignments" on public.user_role_assignments for insert to authenticated with check (private.has_permission('role.role_assign','global',null) and assigned_by = (select auth.uid()));
create policy "Admins update role assignments" on public.user_role_assignments for update to authenticated using (private.has_permission('role.role_revoke','global',null)) with check (private.has_permission('role.role_revoke','global',null));
create policy "Admins read assignment approvals" on public.role_assignment_approvals for select to authenticated using (private.has_permission('role.role_assign','global',null));
create policy "Admins add assignment approvals" on public.role_assignment_approvals for insert to authenticated with check (private.has_permission('role.role_assign','global',null) and approver_id = (select auth.uid()));
create policy "Admin audit read access" on public.audit_logs for select to authenticated using (private.has_permission('audit_log.view','global',null));
create policy "Question categories are readable" on public.question_categories for select to anon, authenticated using (active or private.has_permission('question.assign','global',null));
create policy "Admins manage question categories" on public.question_categories for all to authenticated using (private.has_permission('question.assign','global',null)) with check (private.has_permission('question.assign','global',null));
create policy "Approved public FAQs are readable" on public.faq_entries for select to anon, authenticated using ((published and review_status = 'approved') or private.has_permission('faq.manage','global',null));
create policy "Authorized staff manage FAQs" on public.faq_entries for all to authenticated using (private.has_permission('faq.manage','global',null)) with check (private.has_permission('faq.manage','global',null));
create policy "Staff read assigned questions" on public.community_questions for select to authenticated using (
  private.has_permission('question.view_assigned','assigned',id::text) and exists (select 1 from public.question_assignments qa where qa.question_id = id and qa.assigned_to = (select auth.uid()) and qa.status = 'active')
  or private.has_permission('question.assign','global',null)
);
create policy "Assigned staff update questions" on public.community_questions for update to authenticated using (
  private.has_permission('question.assign','global',null) or (private.has_permission('question.answer_draft','assigned',id::text) and exists (select 1 from public.question_assignments qa where qa.question_id = id and qa.assigned_to = (select auth.uid()) and qa.status = 'active'))
) with check (
  private.has_permission('question.assign','global',null) or (private.has_permission('question.answer_draft','assigned',id::text) and exists (select 1 from public.question_assignments qa where qa.question_id = id and qa.assigned_to = (select auth.uid()) and qa.status = 'active'))
);
create policy "Assigned staff read question messages" on public.question_messages for select to authenticated using (
  private.has_permission('question.view_assigned','assigned',question_id::text) and exists (select 1 from public.question_assignments qa where qa.question_id = question_id and qa.assigned_to = (select auth.uid()) and qa.status = 'active')
  or private.has_permission('question.assign','global',null)
);
create policy "Assigned staff add replies and notes" on public.question_messages for insert to authenticated with check (
  author_kind = 'staff' and author_id = (select auth.uid()) and (private.has_permission('question.assign','global',null) or (private.has_permission('question.answer_draft','assigned',question_id::text) and exists (select 1 from public.question_assignments qa where qa.question_id = question_id and qa.assigned_to = (select auth.uid()) and qa.status = 'active')))
);
create policy "Admins manage question assignments" on public.question_assignments for all to authenticated using (private.has_permission('question.assign','global',null)) with check (private.has_permission('question.assign','global',null) and assigned_by = (select auth.uid()));
create policy "Staff read their question assignments" on public.question_assignments for select to authenticated using (assigned_to = (select auth.uid()));
create policy "Users read their notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Users update their notifications" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users manage notification preferences" on public.notification_preferences for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users read their consent records" on public.consent_records for select to authenticated using (user_id = (select auth.uid()));
create policy "Users record their own consent" on public.consent_records for insert to authenticated with check (user_id = (select auth.uid()) and anonymous_session_hash is null);
create policy "Users read their privacy requests" on public.privacy_requests for select to authenticated using (user_id = (select auth.uid()));
create policy "Users create privacy requests" on public.privacy_requests for insert to authenticated with check (user_id = (select auth.uid()) and status = 'received');
create policy "Privacy officers manage requests" on public.privacy_requests for update to authenticated using (private.has_permission('user.profile_limited','global',null)) with check (private.has_permission('user.profile_limited','global',null));
create policy "Members respond to pending appointments" on public.user_role_assignments for update to authenticated using (user_id = (select auth.uid()) and status = 'pending_acceptance') with check (user_id = (select auth.uid()) and status in ('active','rejected'));

revoke update, delete, truncate on public.audit_logs from anon, authenticated;
revoke insert on public.community_questions, public.question_messages from anon, authenticated;
revoke insert, update, delete on public.faq_entries from anon;
revoke insert, update, delete on public.roles, public.permissions, public.question_private_tokens from anon, authenticated;

comment on table public.user_role_assignments is 'Scoped organizational appointments. Status and date range control access; badges do not.';
comment on table public.community_questions is 'Private-by-default questions. Guest writes and reads use the rate-limited Edge Function.';
comment on table public.question_private_tokens is 'Stores only a digest of a high-entropy guest follow-up token; only service_role may access it.';
insert into public.roles (code, ordinal, name, department_id, symbol, badge_label, duties, limitations, appointment_message)
values
('role_01', 1, 'مالک سامانه', 'governance', '👑', '👑 تاج مالکیت', 'مدیریت مالکیت اصلی، تعیین و عزل مدیرکل، بازیابی اضطراری، کنترل مالکیت دامنه و زیرساخت، مشاهده تنظیمات امنیتی فوق‌حساس.', 'مشاهده رمز خام کاربران و اطلاعات خام کارت بانکی ممنوع؛ عملیات مالی تابع کنترل‌های مستقل.', 'شما به‌عنوان مالک اصلی سامانه شناخته شده‌اید. مسئولیت شما حفاظت از مالکیت، امنیت، استمرار فعالیت و ساختار کل مجموعه است. نشان تاج مالکیت در پروفایل شما ثبت می‌شود. تغییر این سمت از مسیر عادی انتصاب امکان‌پذیر نیست و نیازمند فرایند احراز هویت ویژه است.'),
('role_02', 2, 'مدیرکل', 'governance', '🛡️', '🛡️ سپر مدیریت', 'داشبورد کل، مدیریت واحدها، انتصاب و عزل مدیران در محدوده مجاز، مدیریت نقش‌ها، تأیید سیاست‌های مدیریتی، مشاهده گزارش‌ها و برنامه‌های کلان.', 'انتقال مالکیت، مشاهده رمز کاربران، اطلاعات خام بانکی و حذف سوابق حسابرسی.', 'شما به سمت مدیرکل مجموعه منصوب شده‌اید. مسئولیت اداره واحدها، انتخاب مسئولان، نظارت بر عملکرد، تنظیم سیاست‌های مدیریتی و هماهنگی فعالیت‌های فرهنگی بر عهده شماست. نشان سپر مدیریت به پروفایل شما اضافه شده است.'),
('role_03', 3, 'قائم‌مقام مدیرکل', 'governance', '🤝', '🤝 دست‌های همراه', 'گزارش‌های مدیریتی، پیگیری مصوبات، اداره امور تفویض‌شده، هماهنگی مدیران و جانشینی فقط در بازه فعال تفویض اختیار.', 'جانشینی دائمی، انتقال مالکیت و ارتقای خود.', 'شما قائم‌مقام مدیرکل شده‌اید. وظیفه شما کمک به اداره مجموعه، اجرای مأموریت‌های واگذارشده و هماهنگی واحدهاست. هنگام فعال‌شدن تفویض اختیار، فقط اختیارات مشخص‌شده مدیرکل را در بازه تعیین‌شده دریافت می‌کنید.'),
('role_04', 4, 'مدیر اجرایی کل', 'governance', '🧭', '🧭 قطب‌نمای اجرایی', 'مدیریت وظایف بین واحدها، مشاهده پیشرفت، تعیین مهلت، پیگیری مأموریت‌ها و گزارش اجرایی.', 'تغییر سیاست امنیتی، پرداخت مالی و انتشار محتوای تخصصی بدون مجوز.', 'شما مسئول اجرای برنامه‌های مجموعه هستید. باید پیشرفت فعالیت‌ها را پیگیری کنید، میان واحدها هماهنگی ایجاد کنید و گزارش انجام مأموریت‌ها را به مدیرکل ارائه دهید.'),
('role_05', 5, 'مدیر امنیت و دسترسی', 'governance', '🔐', '🔐 قفل امنیت', 'سیاست ورود، گزارش ورودها، MFA، تعلیق دسترسی مشکوک و بررسی مجوزها.', 'دسترسی آزاد به محتوای محرمانه یا مالی بدون ضرورت و مجوز موردی.', 'شما مسئول حفاظت از امنیت دسترسی‌های سامانه شده‌اید. وظیفه شما شناسایی ورودهای مشکوک، بررسی مجوزها و گزارش خطرهای امنیتی است. دسترسی شما به حوزه امنیت محدود خواهد بود.'),
('role_06', 6, 'بازرس کل', 'governance', '🔍', '🔍 ذره‌بین نظارتی', 'مشاهده گزارش عملکرد، سوابق انتصاب، تغییرات و مغایرت‌ها به‌صورت فقط خواندنی.', 'ویرایش، انتشار، تغییر دسترسی و حذف سوابق.', 'شما به سمت بازرس کل منصوب شده‌اید. وظیفه شما بررسی شفافیت فعالیت‌ها، ارزیابی عملکرد مدیران و تهیه گزارش مستقل از تخلفات یا مغایرت‌هاست. این سمت عمدتاً دسترسی نظارتی و فقط خواندنی دارد.'),
('role_07', 7, 'مدیرکل فرهنگی', 'culture', '🏛️', '🏛️ عمارت فرهنگ', 'مدیریت پروژه‌های فرهنگی، تعیین مدیران پروژه، مشاهده پیش‌نویس‌ها، تأیید محتوایی در سطح واحد و گزارش به مدیرکل.', 'دسترسی مالی یا امنیتی خارج از مجوز.', 'شما مدیرکل فرهنگی شده‌اید. مسئولیت برنامه‌ریزی، هدایت و نظارت بر فعالیت‌های فرهنگی، تعیین مسئولان پروژه‌ها و اطمینان از کیفیت و انسجام محتوای منتشرشده بر عهده شماست.'),
('role_08', 8, 'مدیر بخش فرهنگی', 'culture', '📚', '📚 کتاب‌های فرهنگی', 'مدیریت محتوای واحد خود، تخصیص کار، بررسی پیش‌نویس‌ها، آمار و مدیریت اعضای همان واحد در محدوده مجاز.', 'انتشار تأییدنشده و دسترسی به واحدهای دیگر.', 'شما مدیر یک بخش فرهنگی شده‌اید. وظیفه شما اداره اعضا، کنترل کیفیت مطالب، پیگیری برنامه‌ها و ارسال آثار برای تأیید نهایی است.'),
('role_09', 9, 'مدیر پروژه فرهنگی', 'culture', '🎯', '🎯 هدف پروژه', 'پروژه‌های واگذارشده، افزودن اعضای مجاز، وظایف، مهلت، گزارش پیشرفت و ارسال خروجی برای تأیید.', 'مدیریت پروژه دیگران یا انتشار بدون مجوز.', 'شما مدیر پروژه مشخص‌شده هستید. باید اعضای پروژه را هماهنگ کنید، وظایف را تقسیم کنید و پیشرفت و نتیجه نهایی را گزارش دهید.'),
('role_10', 10, 'نویسنده و پژوهشگر', 'culture', '✍️', '✍️ قلم نویسندگی', 'ایجاد مقاله، نگارش پیش‌نویس، ذخیره نسخه‌ها، اصلاح آثار خود و ارسال برای بررسی.', 'انتشار مستقیم، تأیید مقاله خود و حذف دائمی آثار تأییدشده.', 'شما به‌عنوان نویسنده و پژوهشگر فعالیت خواهید کرد. می‌توانید مقاله، تحقیق و محتوای فرهنگی تولید کنید و پس از تکمیل برای بررسی و انتشار ارسال کنید.'),
('role_11', 11, 'ویراستار', 'culture', '🖋️', '🖋️ قلم ویراستاری', 'ویرایش آثار ارجاع‌شده، اصلاح املا، نیم‌فاصله، ساختار، ثبت پیشنهاد و بازگرداندن به نویسنده.', 'تغییر نتیجه علمی یا فقهی بدون هماهنگی و انتشار مستقیم.', 'شما مسئول ویرایش متون ارجاع‌شده هستید. باید کیفیت زبانی، خوانایی و ساختار آثار را بهبود دهید و تغییرات مهم محتوایی را برای تأیید به نویسنده یا مسئول علمی ارجاع دهید.'),
('role_12', 12, 'محقق و منبع‌سنج', 'culture', '🔬', '🔬 میکروسکوپ تحقیق', 'بررسی منابع، ثبت کتاب‌شناسی، افزودن پیوندها، کنترل ارجاعات، گزارش منبع نامعتبر و پیشنهاد منابع جایگزین.', 'تأیید نهایی فقهی یا انتشار مستقل.', 'شما مسئول بررسی اعتبار منابع و ارجاعات محتوای فرهنگی هستید. باید مشخص کنید هر ادعا به چه منبعی متکی است و موارد نامعتبر یا ناقص را گزارش دهید.'),
('role_13', 13, 'تأییدکننده انتشار', 'culture', '✅', '✅ مهر تأیید', 'بررسی آثار آماده، تأیید، رد مستدل، درخواست اصلاح و اجازه ورود به مرحله انتشار.', 'تأیید محتوای خارج از تخصص یا اثر خود بدون بازبین مستقل.', 'شما مسئول بررسی نهایی آثار فرهنگی هستید. پس از بررسی کیفیت، منابع و انطباق با سیاست محتوایی، می‌توانید اثر را تأیید یا برای اصلاح بازگردانید.'),
('role_14', 14, 'طراح گرافیک', 'culture', '🎨', '🎨 پالت طراحی', 'بارگذاری پوستر، بنر، تصویر، ویرایش آثار خود، ثبت نسخه و ارسال برای تأیید.', 'انتشار عمومی و حذف فایل دیگران.', 'شما به‌عنوان طراح گرافیک فعالیت می‌کنید. مسئولیت شما تولید و آماده‌سازی آثار بصری پروژه‌های واگذارشده و تحویل نسخه نهایی برای بررسی است.'),
('role_15', 15, 'تهیه‌کننده رسانه', 'culture', '🎬', '🎬 دوربین تولید', 'بارگذاری ویدئو، صوت، زیرنویس، تصویر بندانگشتی، ویرایش اطلاعات و ارسال برای بررسی.', 'انتشار رسانه تأییدنشده و تنظیمات محرمانه ذخیره‌سازی.', 'شما مسئول تولید و آماده‌سازی محتوای صوتی و تصویری پروژه‌های محول‌شده هستید. فایل‌ها باید همراه با عنوان، توضیحات و اطلاعات لازم برای بررسی بارگذاری شوند.'),
('role_16', 16, 'مسئول آرشیو', 'culture', '🗃️', '🗃️ بایگانی', 'دسته‌بندی آرشیو، ثبت مشخصات آثار، جست‌وجو، بازیابی نسخه مجاز و انتقال به بایگانی.', 'حذف دائمی آثار مهم، دستکاری سوابق و مشاهده اطلاعات محرمانه بدون مجوز.', 'شما مسئول نگهداری و نظم آرشیو فرهنگی هستید. وظیفه شما دسته‌بندی دقیق آثار، ثبت مشخصات و فراهم‌کردن امکان بازیابی آن‌هاست.'),
('role_17', 17, 'مدیرکل پرسش و پاسخ', 'qa', '💬', '💬 گفت‌وگوی اصلی', 'مدیریت صف سؤال‌ها، انتصاب پاسخ‌گو، ارجاع پرونده، دسته‌بندی، کیفیت و آمار واحد.', 'انتشار پاسخ حساس بدون بازبینی مقرر.', 'شما مدیرکل واحد پرسش و پاسخ هستید. مسئولیت شما اداره سؤالات دریافتی، تقسیم کار، هماهنگی متخصصان و تضمین کیفیت و نظم پاسخ‌گویی است.'),
('role_18', 18, 'مسئول دریافت پرسش‌ها', 'qa', '📥', '📥 صندوق پرسش', 'مشاهده سؤال تازه، تشخیص اسپم، دسته‌بندی اولیه، علامت‌گذاری داده حساس و انتقال به بررسی.', 'مشاهده هویت شخصی غیرضروری و انتشار عمومی.', 'شما مسئول دریافت و بررسی اولیه پرسش‌ها هستید. باید سؤال‌های معتبر را وارد فرایند رسیدگی کنید و موارد اسپم یا دارای اطلاعات حساس را طبق دستورالعمل مدیریت کنید.'),
('role_19', 19, 'مسئول طبقه‌بندی و ارجاع', 'qa', '🗂️', '🗂️ پرونده ارجاع', 'سؤال تأییدشده، تعیین موضوع، انتخاب متخصص، مهلت و پیگیری.', 'انتشار و تغییر پاسخ نهایی.', 'شما مسئول هدایت پرسش‌ها به کارشناسان مناسب هستید. باید موضوع هر سؤال را مشخص کنید، آن را به فرد واجد صلاحیت ارجاع دهید و روند پاسخ‌گویی را پیگیری کنید.'),
('role_20', 20, 'پاسخ‌گوی عمومی', 'qa', '🗣️', '🗣️ صدای پاسخ‌گو', 'مشاهده سؤال ارجاعی، پیش‌نویس، سؤال تکمیلی، منبع و پیگیری واگذارشده.', 'فتوای خارج از صلاحیت، انتشار مستقیم و دسترسی به پرونده نامرتبط.', 'شما پاسخ‌گوی پرسش‌های عمومی شده‌اید. وظیفه شما ارائه پاسخ روشن، محترمانه و مستند به سؤالات ارجاع‌شده و ثبت منابع پاسخ است.'),
('role_21', 21, 'پژوهشگر اسلامی', 'qa', '🕌', '🕌 پژوهش اسلامی', 'تحقیق مبانی اعتقادی و اخلاقی، تهیه پیش‌نویس، ثبت منبع و مشخص‌کردن اختلاف دیدگاه.', 'معرفی نظر شخصی به‌عنوان فتوای قطعی یا اجماع.', 'شما مسئول پژوهش در مبانی اسلامی هستید. باید پرسش‌ها را از منابع معتبر بررسی کنید، تفاوت دیدگاه‌ها را مشخص سازید و نتایج مستند را برای بازبینی ارائه دهید.'),
('role_22', 22, 'کارشناس فقه و احکام', 'qa', '⚖️', '⚖️ ترازوی فقه', 'بررسی سؤال فقهی در محدوده صلاحیت، تعیین مرجع یا مبنا، ثبت مستندات و پیش‌نویس پاسخ.', 'نسبت‌دادن نظر شخصی به مرجع یا پاسخ خارج از صلاحیت.', 'شما به‌عنوان کارشناس فقه و احکام منصوب شده‌اید. مسئولیت شما بررسی دقیق سؤالات شرعی، مشخص‌کردن مبنای فقهی پاسخ و ارائه ارجاعات معتبر است.'),
('role_23', 23, 'پژوهشگر اجتماعی و حقوقی', 'qa', '🌍', '🌍 دیدگاه اجتماعی', 'بررسی پژوهش اجتماعی، قوانین، گزارش معتبر و تحلیل همراه با محدوده جغرافیایی و زمانی.', 'نظر حقوقی قطعی بدون صلاحیت یا تعمیم نمونه محدود.', 'شما مسئول بررسی ابعاد اجتماعی و حقوقی موضوعات محول‌شده هستید. باید منابع به‌روز را معرفی کنید و میان داده آماری، تحلیل علمی و نظر شخصی تفاوت بگذارید.'),
('role_24', 24, 'مسئول بررسی منابع', 'qa', '🧪', '🧪 آزمایشگاه منابع', 'بررسی اصالت ارجاع، متن آیه و روایت، مشخصات کتاب و وضعیت اعتبار منبع.', 'تغییر محتوای متخصص یا تأیید موضوع خارج از حوزه بررسی.', 'شما مسئول راستی‌آزمایی منابع پاسخ‌ها هستید. باید ارجاعات را با متن اصلی تطبیق دهید و موارد نادرست، ناقص یا تأییدنشده را مشخص کنید.'),
('role_25', 25, 'ویراستار پاسخ‌ها', 'qa', '📝', '📝 ویرایش پاسخ', 'اصلاح زبان، نگارش، ساختار و خوانایی پاسخ.', 'تغییر حکم یا نتیجه استدلال بدون تأیید متخصص.', 'شما مسئول آماده‌سازی زبانی پاسخ‌ها هستید. باید پاسخ‌ها را واضح، محترمانه و قابل‌فهم کنید، بدون اینکه معنای علمی یا فقهی آن‌ها تغییر کند.'),
('role_26', 26, 'بازبین تخصصی', 'qa', '🧑‍⚖️', '🧑‍⚖️ داوری علمی', 'بررسی استدلال، منابع، پاسخ کارشناسی، ثبت ایراد، تأیید تخصصی یا درخواست اصلاح.', 'حذف اختلاف معتبر یا تأیید خارج از تخصص.', 'شما مسئول بازبینی تخصصی پاسخ‌ها هستید. باید صحت استدلال و ارجاعات را بررسی کنید و در صورت وجود ایراد، آن را با توضیح روشن برای اصلاح بازگردانید.'),
('role_27', 27, 'ناشر بانک پاسخ‌ها', 'qa', '📣', '📣 انتشار پاسخ', 'انتشار پاسخ تأییدشده، صفحه پرسش و پاسخ، برچسب و نسخه عمومی.', 'انتشار پاسخ تأییدنشده یا عمومی‌کردن سؤال خصوصی بدون رضایت صریح.', 'شما مسئول انتشار پاسخ‌های تأییدشده در بانک عمومی هستید. پیش از انتشار باید مجوز انتشار سؤال، حذف اطلاعات شخصی و تأیید تخصصی پاسخ را کنترل کنید.'),
('role_28', 28, 'مسئول مکالمات خصوصی', 'qa', '🤐', '🤐 گفت‌وگوی محرمانه', 'مشاهده مکالمات ناشناس ارجاعی، ارسال پاسخ خصوصی، دریافت پیگیری و ثبت وضعیت.', 'شناسایی سؤال‌کننده ناشناس یا انتشار مکالمه خصوصی.', 'شما مسئول پیگیری مکالمات خصوصی ارجاع‌شده هستید. باید با رعایت محرمانگی به پرسش‌ها پاسخ دهید و اطلاعات مخاطبان را حفاظت کنید.'),
('role_29', 29, 'ارزیاب کیفیت پاسخ‌ها', 'qa', '📊', '📊 سنجه کیفیت', 'آمار رضایت، بررسی نمونه پاسخ، زمان رسیدگی، سؤال بی‌پاسخ و گزارش کیفیت.', 'تغییر پاسخ یا دسترسی غیرضروری به هویت کاربر.', 'شما مسئول ارزیابی کیفیت پاسخ‌گویی هستید. باید میزان مفیدبودن پاسخ‌ها، مشکلات تکرارشونده و نیازهای آموزشی واحد را بررسی و گزارش کنید.'),
('role_30', 30, 'مدیر جامعه کاربران', 'community', '👥', '👥 اجتماع کاربران', 'مدیریت نظرات عمومی، هماهنگی ناظر، گزارش کاربر، آمار تعامل و قوانین مشارکت.', 'مکالمه خصوصی و اطلاعات مالی.', 'شما مدیر جامعه کاربران شده‌اید. مسئولیت شما فراهم‌کردن فضای محترمانه، رسیدگی به تعاملات و هدایت فعالیت ناظران است. مخالفت محترمانه نباید به‌تنهایی دلیل حذف نظر باشد.'),
('role_31', 31, 'ناظر نظرات', 'community', '🚦', '🚦 چراغ نظارت', 'مشاهده نظر عمومی، پنهان‌سازی موقت مشکوک، حذف اسپم و تخلف مستند، ثبت دلیل و ارجاع اعتراض.', 'حذف نظر فقط به‌دلیل مخالفت یا مشاهده اطلاعات خصوصی.', 'شما به‌عنوان ناظر نظرات منصوب شده‌اید. وظیفه شما اجرای منصفانه مقررات گفتگو، رسیدگی به گزارش‌ها و ثبت علت اقدامات نظارتی است.'),
('role_32', 32, 'مدیر نظرسنجی', 'community', '📋', '📋 مدیریت نظرسنجی', 'مدیریت نظرسنجی مجاز، بررسی سؤال، زمان، جامعه هدف، توقف و مشاهده نتایج.', 'تغییر مخفیانه نتایج یا دسترسی به هویت رأی‌دهندگان ناشناس.', 'شما مسئول مدیریت نظرسنجی‌های مجموعه هستید. باید صحت سؤال‌ها، بی‌طرفی گزینه‌ها، زمان‌بندی و نحوه اعلام نتایج را کنترل کنید.'),
('role_33', 33, 'طراح نظرسنجی', 'community', '🧩', '🧩 طراحی پرسش', 'طراحی سؤال و گزینه، نوع پاسخ، پیش‌نویس، زمان پیشنهادی و ارسال برای تأیید.', 'انتشار نهایی بدون تأیید.', 'شما مسئول طراحی نظرسنجی‌ها هستید. باید سؤالات روشن، قابل‌فهم و بدون جهت‌دهی گمراه‌کننده طراحی کرده و برای تأیید ارسال کنید.'),
('role_34', 34, 'تحلیلگر نظرسنجی', 'community', '📈', '📈 تحلیل داده', 'نتایج تجمیعی، نمودار، گزارش و خروجی آماری.', 'هویت رأی‌دهندگان، تغییر آمار اصلی و انتشار تحلیل تأییدنشده.', 'شما مسئول تحلیل نظرسنجی‌ها هستید. باید نتایج را با روش محاسبه شفاف بررسی کنید و میان داده واقعی، تفسیر و محدودیت‌های آماری تفاوت بگذارید.'),
('role_35', 35, 'مسئول پیشنهادات و انتقادات', 'community', '💡', '💡 اندیشه و پیشنهاد', 'دریافت و دسته‌بندی پیشنهاد، ارجاع، پیگیری و گزارش.', 'افشای هویت ارسال‌کننده یا حذف صرفاً به‌دلیل انتقادی‌بودن.', 'شما مسئول رسیدگی به پیشنهادات و انتقادات کاربران هستید. باید بازخوردها را ثبت، دسته‌بندی و به واحد مربوط منتقل کنید و نتیجه پیگیری را گزارش دهید.'),
('role_36', 36, 'مدیر رویداد و کمپین', 'community', '🎪', '🎪 برگزارکننده رویداد', 'ایجاد رویداد، برنامه، زمان‌بندی، اعضای تیم و گزارش.', 'هزینه‌کرد بدون مجوز مالی.', 'شما مدیر رویدادها و کمپین‌های فرهنگی مشخص‌شده هستید. وظیفه شما طراحی برنامه، هماهنگی اعضا، مدیریت زمان‌بندی و ارائه گزارش نتیجه است.'),
('role_37', 37, 'مسئول اطلاع‌رسانی', 'community', '📢', '📢 بلندگوی اطلاع‌رسانی', 'تهیه اعلان، خبرنامه و اطلاع‌رسانی برای مخاطبان رضایت‌داده.', 'پیام انبوه بدون رضایت یا خبر تأییدنشده.', 'شما مسئول اطلاع‌رسانی مجموعه هستید. باید اخبار و فعالیت‌های تأییدشده را دقیق، به‌موقع و فقط برای مخاطبان مجاز منتشر کنید.'),
('role_38', 38, 'مدیرکل مالی', 'finance', '💰', '💰 مدیریت سرمایه', 'گزارش درآمد و هزینه، بودجه، تعیین مسئول مالی و گزارش دوره‌ای.', 'تأیید مستقل پرداخت ثبت‌شده توسط خودش و مشاهده داده خام کارت.', 'شما مدیرکل مالی مجموعه هستید. مسئولیت شما مدیریت شفاف منابع، نظارت بر حسابداری، بررسی بودجه‌ها و ارائه گزارش مالی مستند به مدیرکل است.'),
('role_39', 39, 'ثبت‌کننده کمک‌ها', 'finance', '🧾', '🧾 دفتر ثبت کمک‌ها', 'مشاهده کمک تأییدشده، ثبت کمک مستند خارج از درگاه، دسته‌بندی و اسناد مجاز.', 'تغییر تراکنش تأییدشده و بازپرداخت.', 'شما مسئول ثبت و دسته‌بندی کمک‌های مردمی هستید. باید اطلاعات دریافتی را با اسناد معتبر تطبیق دهید و از ایجاد ثبت تکراری یا فاقد مدرک جلوگیری کنید.'),
('role_40', 40, 'مسئول تطبیق تراکنش‌ها', 'finance', '🏦', '🏦 تطبیق بانکی', 'شناسه پیگیری، وضعیت پرداخت، تطبیق گزارش درگاه و علامت‌گذاری مغایرت.', 'تغییر دستی وضعیت درگاه یا انتقال وجه.', 'شما مسئول تطبیق تراکنش‌های مالی هستید. باید وضعیت واقعی پرداخت‌ها را با گزارش درگاه و سوابق سایت مطابقت دهید و مغایرت‌ها را گزارش کنید.'),
('role_41', 41, 'خزانه‌دار', 'finance', '🗝️', '🗝️ کلید خزانه', 'دفتر خزانه، ثبت ورود و خروج وجه، صورت‌حساب و ثبت درخواست پرداخت.', 'تأیید درخواست خود یا حذف تراکنش.', 'شما خزانه‌دار مجموعه هستید. مسئولیت نگهداری سوابق ورود و خروج منابع، ثبت اسناد و ارائه صورت‌حساب دقیق بر عهده شماست.'),
('role_42', 42, 'مسئول تخصیص بودجه', 'finance', '🪙', '🪙 بودجه پروژه', 'پیشنهاد بودجه، بررسی درخواست هزینه، میزان مصرف و گزارش انحراف.', 'انتقال مستقل وجه یا تأیید پرداخت نهایی.', 'شما مسئول برنامه‌ریزی و تخصیص بودجه هستید. باید نیازهای مالی پروژه‌ها را ارزیابی و پیشنهاد بودجه و گزارش مصرف را به مدیر مالی ارائه کنید.'),
('role_43', 43, 'تأییدکننده پرداخت‌ها', 'finance', '🧮', '🧮 حساب تأیید', 'بررسی مدارک، تأیید یا رد درخواست مجاز، بودجه و ثبت دلیل.', 'تأیید درخواست خود یا عبور از سقف مجاز.', 'شما مسئول بررسی و تأیید درخواست‌های پرداخت هستید. پیش از تأیید باید مدارک، بودجه، مقصد و مجوز درخواست را کنترل کنید.'),
('role_44', 44, 'حسابرس مالی', 'finance', '🕵️', '🕵️ حسابرسی', 'مشاهده اسناد، تراکنش، بودجه، سوابق و تهیه گزارش مستقل.', 'تغییر، تأیید پرداخت و حذف سند.', 'شما حسابرس مالی مجموعه شده‌اید. مسئولیت شما بررسی صحت اسناد، شناسایی مغایرت‌ها و گزارش مستقل وضعیت مالی به مدیرکل یا مرجع نظارتی است.'),
('role_45', 45, 'مدیر کمپین‌های مالی', 'finance', '🎗️', '🎗️ حمایت مردمی', 'ایجاد کمپین، هدف مالی، توضیحات، زمان و آمار تجمیعی.', 'تغییر رقم واقعی دریافتی یا انتقال منابع.', 'شما مسئول اداره کمپین‌های حمایت مالی هستید. باید هدف، نیاز مالی، زمان‌بندی و گزارش پیشرفت کمپین را به‌صورت شفاف مدیریت کنید.'),
('role_46', 46, 'مدیرکل پشتیبانی', 'support', '🎧', '🎧 هدست مدیریت پشتیبانی', 'صف تیکت، انتخاب کارشناس، وضعیت درخواست، اولویت و کیفیت.', 'اطلاعات خصوصی پرسش‌وپاسخ یا مالی نامرتبط.', 'شما مدیرکل پشتیبانی شده‌اید. وظیفه شما اداره کارشناسان، کنترل کیفیت خدمات، کاهش درخواست‌های معوق و رسیدگی به مشکلات حل‌نشده کاربران است.'),
('role_47', 47, 'کارشناس پشتیبانی سطح یک', 'support', '🛎️', '🛎️ زنگ پاسخ‌گویی', 'تیکت ارجاع‌شده، پاسخ مشکلات عمومی، راهنما و ارجاع تخصصی.', 'تنظیمات حساس حساب یا اطلاعات مالی کامل.', 'شما کارشناس پشتیبانی سطح یک هستید. باید به پرسش‌های معمول کاربران پاسخ دهید و مشکلات خارج از حوزه خود را به متخصص مربوط ارجاع دهید.'),
('role_48', 48, 'کارشناس فنی سطح دو', 'support', '🖥️', '🖥️ نمایشگر فنی', 'گزارش خطای تیکت‌های ارجاعی، عیب‌یابی، آزمایش محیط مجاز و ثبت نتیجه.', 'پایگاه داده عملیاتی نامحدود، رمز و مالی.', 'شما کارشناس فنی سطح دو هستید. وظیفه شما بررسی مشکلات پیچیده، عیب‌یابی و ارائه راه‌حل فنی مستند است.'),
('role_49', 49, 'مسئول حساب‌های کاربری', 'support', '🪪', '🪪 هویت کاربری', 'بازیابی حساب، وضعیت عضویت، فرایند تأیید و ارجاع مورد مشکوک.', 'مشاهده رمز یا دورزدن احراز هویت.', 'شما مسئول رسیدگی به حساب‌های کاربری شده‌اید. باید مشکلات عضویت، بازیابی و تأیید حساب را از طریق فرایندهای امن پیگیری کنید.'),
('role_50', 50, 'مسئول حریم خصوصی', 'support', '🕊️', '🕊️ حریم امن', 'درخواست مشاهده، اصلاح یا حذف داده، بررسی رضایت و سیاست محرمانگی.', 'استفاده از اطلاعات برای اهداف دیگر یا مشاهده داده نامرتبط.', 'شما مسئول حفاظت از حریم خصوصی کاربران هستید. وظیفه شما رسیدگی به درخواست‌های مربوط به داده‌های شخصی و اطمینان از اجرای سیاست‌های محرمانگی است.'),
('role_51', 51, 'مدیرکل فنی', 'technology', '⚙️', '⚙️ چرخ‌دنده مدیریت', 'برنامه فنی، نظارت بر توسعه، هماهنگی برنامه‌نویس، بررسی نسخه و تغییرات فنی مجاز.', 'تغییر مخفیانه سوابق یا دسترسی خودکار به مالی.', 'شما مدیرکل فنی مجموعه هستید. مسئولیت شما هماهنگی توسعه، پایداری سامانه، بررسی کیفیت فنی و مدیریت اجرای تغییرات مجاز است.'),
('role_52', 52, 'توسعه‌دهنده', 'technology', '💻', '💻 کدنویسی', 'مخزن کد مجاز، ساخت و اصلاح قابلیت، آزمایش، ثبت درخواست ادغام و توسعه در محیط آزمایشی.', 'دسترسی نامحدود به اطلاعات تولیدی، کلید اصلی و انتشار مستقیم در محیط اصلی.', 'شما توسعه‌دهنده سامانه شده‌اید. وظیفه شما پیاده‌سازی قابلیت‌های واگذارشده، رفع اشکال، نوشتن آزمایش و تحویل کد برای بازبینی است.'),
('role_53', 53, 'مدیر زیرساخت و پشتیبان‌گیری', 'technology', '☁️', '☁️ ابر زیرساخت', 'پایش سرویس، مدیریت نسخه پشتیبان، سلامت زیرساخت و بازیابی تأییدشده.', 'حذف هم‌زمان نسخه اصلی و پشتیبان یا مشاهده غیرضروری داده محرمانه.', 'شما مسئول زیرساخت و پشتیبان‌گیری هستید. باید از استمرار سرویس، تهیه نسخه‌های پشتیبان، آزمایش بازیابی و گزارش مشکلات زیرساخت اطمینان حاصل کنید.'),
('role_54', 54, 'ممیز امنیتی فنی', 'technology', '🧯', '🧯 سپر ممیزی', 'تنظیمات امنیتی مجاز، بررسی سطح حمله، آزمون تأییدشده و گزارش آسیب‌پذیری.', 'آزمون مخرب یا تغییر محیط اصلی بدون مجوز.', 'شما مسئول ارزیابی امنیت فنی سامانه هستید. باید آسیب‌پذیری‌ها را در محدوده مجاز شناسایی، مستند و برای رفع آن‌ها پیشنهاد ارائه کنید.'),
('role_55', 55, 'مدیر یکپارچه‌سازی', 'technology', '🔌', '🔌 اتصال سامانه‌ها', 'اتصال درگاه، ایمیل، پیامک و API مجاز، وضعیت وب‌هوک و خطای اتصال.', 'مشاهده خام secret یا تغییر مقصد پرداخت بدون تأیید مستقل.', 'شما مدیر یکپارچه‌سازی سامانه‌ها هستید. مسئولیت شما ایجاد و نگهداری اتصالات فنی مجاز، بررسی عملکرد سرویس‌ها و گزارش خطاهای ارتباطی است.'),
('role_56', 56, 'مدیر عملیات چت', 'chat', '🎧', '🎧 عملیات گفت‌وگو', 'مدیریت صف چت، شیفت، تخصیص، ظرفیت پاسخ‌گوها، گزارش مکالمات و رسیدگی عملیاتی.', 'مشاهده مالی یا اطلاعات هویتی غیرضروری سؤال‌کنندگان.', 'شما مدیر عملیات چت هستید. مسئولیت شما مدیریت صف‌های گفت‌وگو، تنظیم شیفت‌ها، تخصیص مکالمات و پایش عملکرد پاسخ‌گویان است.'),
('role_57', 57, 'پاسخ‌گوی آنلاین', 'chat', '💬', '💬 پیام زنده', 'مشاهده مکالمات تخصیص‌یافته، ارسال پیام، استفاده از قالب مجاز، انتقال به متخصص و ثبت خلاصه.', 'مشاهده مکالمات نامرتبط و انتشار عمومی بدون رضایت.', 'شما پاسخ‌گوی آنلاین مجموعه هستید. وظیفه شما گفت‌وگوی محترمانه با کاربران، پاسخ به موضوعات در محدوده تخصص و ارجاع موارد خارج از صلاحیت است.'),
('role_58', 58, 'مدیر بانک پاسخ‌ها', 'chat', '📚', '📚 کتابخانه پاسخ', 'ساخت و اصلاح مدخل FAQ، دسته‌بندی، نسخه‌بندی و ارسال برای بازبینی.', 'تأیید تخصصی یا انتشار پاسخ فقهی بدون بررسی مجاز.', 'شما مدیر بانک پاسخ‌ها شده‌اید. وظیفه شما سازمان‌دهی پرسش‌های پرتکرار، نگهداری نسخه‌های معتبر و هماهنگی بازبینی پاسخ‌هاست.'),
('role_59', 59, 'مدیر پاسخ‌های سریع', 'chat', '⚡', '⚡ پاسخ فوری', 'ساخت قالب، دسته‌بندی، نسخه‌بندی، غیرفعال‌کردن قالب قدیمی و ارسال برای تأیید.', 'ارسال خودکار پاسخ حساس بدون بررسی.', 'شما مسئول کتابخانه پاسخ‌های سریع هستید. باید قالب‌های مفید، دقیق و به‌روز تهیه کنید تا پاسخ‌گویان بتوانند با حفظ کیفیت سریع‌تر پاسخ دهند.'),
('role_60', 60, 'ناظر هوش مصنوعی', 'chat', '🤖', '🤖 هوش مصنوعی مسئولانه', 'مدیریت منابع مجاز، بررسی خروجی، گزارش خطا، تنظیم ارجاع انسانی و سنجش کیفیت.', 'انتشار مستقل پاسخ حساس یا تغییر سوابق پاسخ انسانی.', 'شما ناظر قابلیت‌های هوش مصنوعی هستید. مسئولیت شما بررسی کیفیت پیشنهادها، کنترل منابع، ثبت خطاها و اطمینان از ارجاع موارد حساس به انسان است.'),
('role_61', 61, 'مسئول رسیدگی مجدد', 'chat', '🔄', '🔄 بازنگری', 'مشاهده پرونده‌های اعتراض‌شده، ارجاع به بازبین دیگر، ثبت نتیجه بازنگری و درخواست پاسخ تکمیلی.', 'حذف اعتراض یا تغییر پاسخ بدون ثبت دلیل.', 'شما مسئول رسیدگی مجدد به پاسخ‌ها هستید. باید درخواست‌های بازبینی را مستقل بررسی کنید و نتیجه را با دلیل و منبع ثبت کنید.'),
('role_62', 62, 'مدیر نظارت بر گفت‌وگو', 'chat', '🛡️', '🛡️ سپر گفت‌وگو', 'بررسی گزارش تخلف چت، مدیریت محدودیت‌های رفتاری متناسب، ثبت دلیل و رسیدگی به اعتراض.', 'حذف انتقاد محترمانه یا دسترسی به محتوای خصوصی نامرتبط.', 'شما مدیر نظارت بر گفت‌وگو هستید. وظیفه شما حفظ محیط امن و محترمانه، رسیدگی منصفانه به گزارش‌ها و ثبت دلیل اقدامات نظارتی است.'),
('role_63', 63, 'تحلیلگر مکالمات', 'chat', '📊', '📊 تحلیل گفت‌وگو', 'آمار تجمیعی، زمان پاسخ‌گویی، موضوعات پرتکرار، کیفیت و گزارش ظرفیت.', 'شناسایی کاربران یا مشاهده متن خصوصی کامل بدون مجوز موردی.', 'شما تحلیلگر مکالمات هستید. باید داده‌های تجمیعی گفت‌وگوها را بررسی کنید، نیازهای کاربران را شناسایی و پیشنهادهای بهبود پاسخ‌گویی را ارائه دهید.')
on conflict (code) do update set ordinal = excluded.ordinal, name = excluded.name, department_id = excluded.department_id,
  symbol = excluded.symbol, badge_label = excluded.badge_label, duties = excluded.duties,
  limitations = excluded.limitations, appointment_message = excluded.appointment_message;

insert into public.role_permissions (role_code, permission_code, scope_type) values
  ('role_02','role.role_assign','global'), ('role_02','role.role_revoke','global'),
  ('role_02','question.assign','global'), ('role_02','question.answer_draft','global'),
  ('role_02','question.publish','global'), ('role_02','faq.manage','global'),
  ('role_02','setting.settings_manage','global'), ('role_02','audit_log.view','global'),
  ('role_03','role.assign_scoped','department'), ('role_03','report.view','department'),
  ('role_04','project.manage_team','department'), ('role_04','report.view','department'),
  ('role_05','audit_log.view','global'), ('role_05','setting.view','global'),
  ('role_06','audit_log.view','global'), ('role_06','report.view','global'),
  ('role_07','project.view','department'), ('role_07','project.assign','department'), ('role_07','article.review','department'),
  ('role_08','article.view','department'), ('role_08','article.assign','department'), ('role_08','article.review','department'),
  ('role_09','project.view','project'), ('role_09','project.edit_department','project'), ('role_09','project.manage_team','project'),
  ('role_10','article.create','own'), ('role_10','article.edit_own','own'), ('role_10','article.submit','own'),
  ('role_11','article.edit_assigned','assigned'), ('role_11','article.review','assigned'),
  ('role_12','article.review','assigned'), ('role_12','report.view','assigned'),
  ('role_13','article.approve','department'), ('role_13','article.publish','department'),
  ('role_14','media.create','own'), ('role_14','media.edit_own','own'), ('role_14','media.submit','own'),
  ('role_15','media.create','assigned'), ('role_15','media.edit_assigned','assigned'), ('role_15','media.submit','assigned'),
  ('role_16','media.view','department'), ('role_16','media.archive','department'),
  ('role_17','question.assign','global'), ('role_17','question.view_assigned','assigned'), ('role_17','report.view','department'),
  ('role_18','question.view_assigned','assigned'), ('role_18','question.submit','assigned'),
  ('role_19','question.assign','global'), ('role_19','question.view_assigned','assigned'),
  ('role_20','question.view_assigned','assigned'), ('role_20','question.answer_draft','assigned'),
  ('role_21','question.view_assigned','assigned'), ('role_21','question.answer_draft','assigned'),
  ('role_22','question.view_assigned','assigned'), ('role_22','question.answer_draft','assigned'),
  ('role_23','question.view_assigned','assigned'), ('role_23','question.answer_draft','assigned'),
  ('role_24','question.view_assigned','assigned'), ('role_24','question.approve_specialist','assigned'),
  ('role_25','question.view_assigned','assigned'), ('role_25','question.answer_draft','assigned'),
  ('role_26','question.view_assigned','assigned'), ('role_26','question.approve_specialist','assigned'),
  ('role_27','question.publish','global'), ('role_27','question.view_assigned','assigned'),
  ('role_28','question.view_private','assigned'), ('role_28','question.answer_draft','assigned'),
  ('role_29','question.view_assigned','assigned'), ('role_29','report.view','department'),
  ('role_30','comment.view','department'), ('role_30','comment.manage_team','department'),
  ('role_31','comment.view','assigned'), ('role_31','comment.review','assigned'),
  ('role_32','poll.create','department'), ('role_32','poll.approve','department'), ('role_32','poll.results_aggregate','department'),
  ('role_33','poll.create','own'), ('role_33','poll.submit','own'),
  ('role_34','poll.results_aggregate','department'), ('role_34','report.view','department'),
  ('role_35','comment.submit','own'), ('role_35','comment.view','department'),
  ('role_36','project.create','department'), ('role_36','project.manage_team','department'),
  ('role_37','notification.create','department'), ('role_37','notification.publish','department'),
  ('role_38','donation.view_aggregate','global'), ('role_38','report.view','global'),
  ('role_39','donation.view_aggregate','assigned'), ('role_40','transaction.reconcile','assigned'),
  ('role_41','donation.view_aggregate','assigned'), ('role_42','project.view','department'),
  ('role_43','transaction.approve','assigned'), ('role_44','audit_log.view','global'), ('role_44','report.view','global'),
  ('role_45','donation.view_aggregate','department'), ('role_45','project.view','department'),
  ('role_46','ticket.view','department'), ('role_46','ticket.assign','department'),
  ('role_47','support.ticket_assigned','assigned'), ('role_48','support.ticket_assigned','assigned'),
  ('role_49','support.ticket_assigned','assigned'), ('role_49','user.profile_limited','assigned'),
  ('role_50','user.profile_limited','global'), ('role_50','audit_log.view','assigned'),
  ('role_51','project.view','department'), ('role_51','report.view','department'),
  ('role_52','article.create','own'), ('role_52','article.edit_own','own'), ('role_52','report.view','assigned'),
  ('role_53','report.view','global'), ('role_54','audit_log.view','global'), ('role_54','report.view','global'),
  ('role_55','setting.view','assigned'), ('role_55','report.view','assigned'),
  ('role_56','chat.view','department'), ('role_56','chat.transfer','department'), ('role_56','report.view','department'),
  ('role_57','chat.reply_assigned','assigned'), ('role_57','chat.transfer','assigned'), ('role_57','chat.internal_note','assigned'),
  ('role_58','faq.manage','global'), ('role_59','faq.manage','assigned'),
  ('role_60','report.view','department'), ('role_61','question.view_assigned','assigned'), ('role_61','question.approve_specialist','assigned'),
  ('role_62','chat.moderate','global'), ('role_63','report.view','global')
on conflict do nothing;

create function private.guard_role_assignment_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.assigned_by = new.user_id then
    raise exception 'A person cannot appoint themselves';
  end if;
  if new.status = 'active' then
    raise exception 'Appointments must be accepted by the appointee before access starts';
  end if;
  if new.role_code = 'role_01' and new.status <> 'pending_approval' then
    raise exception 'Owner appointments require two separate approvals';
  end if;
  if new.role_code <> 'role_01' and new.status not in ('pending_acceptance', 'pending_approval') then
    raise exception 'New appointments must await acceptance';
  end if;
  return new;
end;
$$;
create function private.guard_role_assignment_update()
returns trigger language plpgsql set search_path = '' as $$
declare workflow_update boolean := coalesce(current_setting('app.allow_appointment_workflow', true), '') = 'true';
declare approval_count integer;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if workflow_update then
    return new;
  end if;
  if auth.uid() = old.user_id and old.status = 'pending_acceptance' and new.status in ('active', 'rejected') then
    if new.status = 'active' then
      if old.role_code = 'role_01' then
        select count(distinct approver_id)::integer into approval_count
        from public.role_assignment_approvals
        where assignment_id = old.id and decision = 'approved' and approver_id <> old.user_id;
        if approval_count < 2 then
          raise exception 'The owner role requires two independent approvals';
        end if;
      end if;
      new.accepted_at := now();
    else
      new.accepted_at := null;
    end if;
    return new;
  end if;
  if private.has_permission('role.role_revoke', 'global', null)
      and new.status in ('suspended', 'ended', 'cancelled')
      and old.status in ('pending_approval', 'pending_acceptance', 'active', 'suspended') then
    return new;
  end if;
  raise exception 'Appointment state transition is not permitted';
end;
$$;
create function private.process_role_assignment_approval()
returns trigger language plpgsql security definer set search_path = '' as $$
declare assignment_row public.user_role_assignments%rowtype;
declare approval_count integer;
begin
  select * into assignment_row from public.user_role_assignments where id = new.assignment_id for update;
  if assignment_row.id is null or assignment_row.status <> 'pending_approval' then
    return new;
  end if;
  if new.decision = 'rejected' then
    perform set_config('app.allow_appointment_workflow', 'true', true);
    update public.user_role_assignments set status = 'rejected' where id = new.assignment_id;
    perform set_config('app.allow_appointment_workflow', '', true);
    return new;
  end if;
  select count(distinct approver_id)::integer into approval_count
  from public.role_assignment_approvals
  where assignment_id = new.assignment_id and decision = 'approved' and approver_id <> assignment_row.user_id;
  if approval_count >= 2 then
    perform set_config('app.allow_appointment_workflow', 'true', true);
    update public.user_role_assignments set status = 'pending_acceptance' where id = new.assignment_id;
    perform set_config('app.allow_appointment_workflow', '', true);
    insert into public.notifications (user_id, notification_type, title, body, href)
    select assignment_row.user_id, 'role_appointment', 'درخواست پذیرش سمت مالک',
      r.appointment_message || E'\n\nمحدوده: ' || assignment_row.scope_type ||
      E'\nمجوزهای این سمت: ' || coalesce((select string_agg(rp.permission_code, '، ' order by rp.permission_code)
        from public.role_permissions rp where rp.role_code = r.code and (rp.scope_type = assignment_row.scope_type or rp.scope_type = 'global')), 'بدون مجوز فعال'),
      '/profile'
    from public.roles r where r.code = assignment_row.role_code;
  end if;
  return new;
end;
$$;
create function private.log_role_assignment_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, reason, before_data, after_data)
  values (
    auth.uid(),
    case when tg_op = 'INSERT' then 'role.assignment.created' else 'role.assignment.status_changed' end,
    'user_role_assignment',
    coalesce(new.id, old.id)::text,
    coalesce(new.reason, old.reason),
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new)
  );
  return new;
end;
$$;
create function private.log_role_assignment_approval()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, resource_type, resource_id, reason, after_data)
  values (new.approver_id, 'role.assignment.approved', 'role_assignment_approval', new.id::text, new.reason, to_jsonb(new));
  return new;
end;
$$;
create function private.notify_role_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending_acceptance' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    insert into public.notifications (user_id, notification_type, title, body, href)
    select new.user_id, 'role_appointment', 'درخواست پذیرش سمت',
      r.appointment_message || E'\n\nمحدوده: ' || new.scope_type ||
      E'\nمجوزهای این سمت: ' || coalesce((select string_agg(rp.permission_code, '، ' order by rp.permission_code)
        from public.role_permissions rp where rp.role_code = r.code and (rp.scope_type = new.scope_type or rp.scope_type = 'global')), 'بدون مجوز فعال'),
      '/profile'
    from public.roles r where r.code = new.role_code;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_role_assignment_insert() from public, anon, authenticated;
revoke all on function private.guard_role_assignment_update() from public, anon, authenticated;
revoke all on function private.process_role_assignment_approval() from public, anon, authenticated;
revoke all on function private.log_role_assignment_change() from public, anon, authenticated;
revoke all on function private.log_role_assignment_approval() from public, anon, authenticated;
revoke all on function private.notify_role_assignment() from public, anon, authenticated;
create trigger guard_role_assignment_insert before insert on public.user_role_assignments
for each row execute function private.guard_role_assignment_insert();
create trigger guard_role_assignment_update before update of status on public.user_role_assignments
for each row execute function private.guard_role_assignment_update();
create trigger process_role_assignment_approval after insert on public.role_assignment_approvals
for each row execute function private.process_role_assignment_approval();
create trigger log_role_assignment_change after insert or update of status on public.user_role_assignments
for each row execute function private.log_role_assignment_change();
create trigger notify_role_assignment after insert or update of status on public.user_role_assignments
for each row execute function private.notify_role_assignment();
create trigger audit_role_assignment_approval after insert on public.role_assignment_approvals
for each row execute function private.log_role_assignment_approval();
commit;
