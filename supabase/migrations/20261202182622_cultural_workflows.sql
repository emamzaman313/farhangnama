-- Scoped project, publishing, polling, support, finance and chat workflow foundations.
-- Existing posts and donation/support request records are retained.
begin;

create table public.cultural_projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 4 and 180),
  summary text not null check (char_length(summary) between 10 and 600),
  goal text not null default '', description text not null default '',
  department_id text references public.departments(id) on delete set null,
  status text not null default 'proposed' check (status in ('proposed','active','paused','completed','archived')),
  starts_at timestamptz, ends_at timestamptz, cover_url text, cover_alt text not null default '',
  public_comments_enabled boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  archived_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at),
  check ((status not in ('active','completed')) or (approved_by is not null and approved_at is not null))
);
create index cultural_projects_status_idx on public.cultural_projects(status, starts_at desc);
create table public.project_members (
  project_id uuid not null references public.cultural_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('owner','lead','member')),
  status text not null default 'requested' check (status in ('requested','active','declined','ended')),
  requested_at timestamptz not null default now(), decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key(project_id,user_id)
);
create index project_members_user_status_idx on public.project_members(user_id,status);
create table public.project_tasks (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references public.cultural_projects(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 180), description text not null default '',
  status text not null default 'todo' check (status in ('todo','in_progress','blocked','done','cancelled')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to uuid references auth.users(id) on delete set null, due_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index project_tasks_assignee_idx on public.project_tasks(assigned_to,status,due_at);

create table public.content_submissions (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references auth.users(id) on delete restrict,
  project_id uuid references public.cultural_projects(id) on delete set null,
  department_id text references public.departments(id) on delete set null,
  title text not null, content text not null, content_type text not null default 'article' check (content_type in ('article','story','media','report')),
  status text not null default 'draft' check (status in ('draft','submitted','editing','source_check','specialist_review','approved','published','rejected','archived')),
  current_version integer not null default 1 check (current_version > 0), rejection_reason text,
  published_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index content_submissions_author_status_idx on public.content_submissions(author_id,status,updated_at desc);
create table public.content_versions (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null references public.content_submissions(id) on delete cascade,
  version integer not null, title text not null, content text not null, change_note text not null default '',
  created_by uuid not null references auth.users(id) on delete restrict, created_at timestamptz not null default now(),
  unique(submission_id,version)
);
create table public.content_reviews (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null references public.content_submissions(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete restrict,
  stage text not null check (stage in ('editorial','sources','specialist','publication')),
  decision text not null check (decision in ('approved','changes_requested','rejected')),
  notes text not null default '', created_at timestamptz not null default now()
);
create index content_reviews_submission_idx on public.content_reviews(submission_id,created_at);

create table public.polls (
  id uuid primary key default gen_random_uuid(), title text not null, purpose text not null, methodology text not null default '',
  department_id text references public.departments(id) on delete set null,
  audience text not null default 'بازدیدکنندگان فرهنگ‌نما', limitations text not null default 'نتایج فقط نظر شرکت‌کنندگان این نظرسنجی است و نمایندهٔ کل جامعه نیست.',
  status text not null default 'draft' check (status in ('draft','pending_review','approved','active','closed','archived')),
  anonymous boolean not null default true, allow_multiple boolean not null default false,
  show_results boolean not null default false, starts_at timestamptz, ends_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (status not in ('approved','active') or (approved_by is not null and approved_at is not null))
);
create index polls_public_idx on public.polls(status,starts_at,ends_at);
create table public.poll_questions (
  id uuid primary key default gen_random_uuid(), poll_id uuid not null references public.polls(id) on delete cascade,
  prompt text not null, question_type text not null check (question_type in ('single','multiple','scale','short_text','long_text','ranking')),
  sort_order smallint not null default 1, required boolean not null default true,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings)='object'), created_at timestamptz not null default now(),
  unique(poll_id,sort_order)
);
create table public.poll_options (
  id uuid primary key default gen_random_uuid(), question_id uuid not null references public.poll_questions(id) on delete cascade,
  label text not null, sort_order smallint not null, is_opt_out boolean not null default false, created_at timestamptz not null default now(),
  unique(question_id,sort_order)
);
create table public.poll_responses (
  id uuid primary key default gen_random_uuid(), poll_id uuid not null references public.polls(id) on delete cascade,
  voter_hash text not null, response jsonb not null check (jsonb_typeof(response)='object'),
  submitted_at timestamptz not null default now(), unique(poll_id,voter_hash)
);
create index poll_responses_poll_idx on public.poll_responses(poll_id,submitted_at);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete restrict,
  subject text not null check (char_length(subject) between 4 and 180), category text not null,
  status text not null default 'received' check (status in ('received','reviewing','needs_information','answered','closed')),
  assigned_to uuid references auth.users(id) on delete set null, priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), closed_at timestamptz
);
create index support_tickets_user_idx on public.support_tickets(user_id,status,created_at desc);
create index support_tickets_assignee_idx on public.support_tickets(assigned_to,status,created_at);
create table public.support_messages (
  id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict, is_staff boolean not null default false,
  body text not null check (char_length(body) between 1 and 8000), created_at timestamptz not null default now()
);
create index support_messages_ticket_idx on public.support_messages(ticket_id,created_at);

create table public.donation_campaigns (
  id uuid primary key default gen_random_uuid(), slug text not null unique, title text not null, purpose text not null,
  target_toman bigint check (target_toman is null or target_toman > 0), status text not null default 'draft' check (status in ('draft','active','paused','completed','archived')),
  starts_at timestamptz, ends_at timestamptz, created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status not in ('active','completed') or (approved_by is not null and approved_at is not null))
);
create table public.campaign_budget_allocations (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.donation_campaigns(id) on delete restrict,
  project_id uuid references public.cultural_projects(id) on delete set null, amount_toman bigint not null check (amount_toman > 0),
  description text not null, created_by uuid not null references auth.users(id) on delete restrict,
  approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz, created_at timestamptz not null default now(),
  check (approved_by is null or approved_by <> created_by)
);
create table public.expenses (
  id uuid primary key default gen_random_uuid(), campaign_id uuid references public.donation_campaigns(id) on delete restrict,
  project_id uuid references public.cultural_projects(id) on delete set null, amount_toman bigint not null check (amount_toman > 0),
  description text not null, receipt_path text, status text not null default 'submitted' check (status in ('submitted','approved','rejected','paid','reconciled')),
  submitted_by uuid not null references auth.users(id) on delete restrict, approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz, paid_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (approved_by is null or approved_by <> submitted_by)
);

create table public.chat_shifts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null, status text not null default 'scheduled' check (status in ('scheduled','active','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict, created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create table public.chat_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('on_duty','away','offline')),
  shift_id uuid references public.chat_shifts(id) on delete set null, heartbeat_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete set null,
  guest_token_hash text unique, topic text not null, status text not null default 'waiting' check (status in ('waiting','assigned','active','transferred','closed','abandoned')),
  assigned_to uuid references auth.users(id) on delete set null, assigned_at timestamptz, closed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((user_id is null) <> (guest_token_hash is null))
);
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(), session_id uuid not null references public.chat_sessions(id) on delete cascade,
  author_kind text not null check (author_kind in ('guest','member','staff','system')),
  author_id uuid references auth.users(id) on delete set null, body text not null check (char_length(body) between 1 and 4000),
  is_internal boolean not null default false, created_at timestamptz not null default now(),
  check ((author_kind in ('member','staff') and author_id is not null) or (author_kind in ('guest','system') and author_id is null))
);
create index chat_messages_session_idx on public.chat_messages(session_id,created_at);

create function private.guard_content_workflow_update() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() = old.author_id and new.status is distinct from old.status then
    if not (old.status = 'draft' and new.status = 'submitted') then
      raise exception 'Authors may only submit their own draft; reviewers control later workflow states';
    end if;
  end if;
  if new.author_id is distinct from old.author_id then raise exception 'Submission ownership cannot be changed'; end if;
  return new;
end;
$$;
create function private.guard_poll_update() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status in ('approved','active','closed','archived') and auth.uid() = old.created_by then
    raise exception 'A poll cannot be edited by its creator after review';
  end if;
  if new.created_by is distinct from old.created_by then raise exception 'Poll ownership cannot be changed'; end if;
  return new;
end;
$$;
create function private.guard_expense_update() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.amount_toman is distinct from old.amount_toman or new.submitted_by is distinct from old.submitted_by or new.campaign_id is distinct from old.campaign_id or new.project_id is distinct from old.project_id then
    raise exception 'Submitted expense details are immutable';
  end if;
  if new.status is distinct from old.status then
    if old.status='submitted' and new.status in ('approved','rejected') then
      if auth.uid() is null or auth.uid()=old.submitted_by then raise exception 'Expense approval must be independent'; end if;
      new.approved_by := auth.uid(); new.approved_at := now();
    elsif old.status='approved' and new.status='paid' then
      new.paid_at := now();
    elsif old.status='paid' and new.status='reconciled' then
      null;
    else raise exception 'Invalid expense state transition';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_content_workflow_update() from public,anon,authenticated;
revoke all on function private.guard_poll_update() from public,anon,authenticated;
revoke all on function private.guard_expense_update() from public,anon,authenticated;
create trigger guard_content_workflow_update before update on public.content_submissions for each row execute function private.guard_content_workflow_update();
create trigger guard_poll_update before update on public.polls for each row execute function private.guard_poll_update();
create trigger guard_expense_update before update on public.expenses for each row execute function private.guard_expense_update();

do $$ declare t text; begin
  foreach t in array array['cultural_projects','project_members','project_tasks','content_submissions','content_versions','content_reviews','polls','poll_questions','poll_options','poll_responses','support_tickets','support_messages','donation_campaigns','campaign_budget_allocations','expenses','chat_shifts','chat_presence','chat_sessions','chat_messages'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

revoke all on public.cultural_projects,public.project_members,public.project_tasks,public.content_submissions,public.content_versions,public.content_reviews,
  public.polls,public.poll_questions,public.poll_options,public.poll_responses,public.support_tickets,public.support_messages,
  public.donation_campaigns,public.campaign_budget_allocations,public.expenses,public.chat_shifts,public.chat_presence,public.chat_sessions,public.chat_messages,public.content_versions,public.content_reviews
from public,anon,authenticated;
grant select on public.cultural_projects,public.polls,public.poll_questions,public.poll_options,public.donation_campaigns to anon,authenticated;
grant select,insert,update,delete on public.cultural_projects,public.project_members,public.project_tasks,public.content_submissions,public.content_versions,public.content_reviews,
  public.polls,public.poll_questions,public.poll_options,public.support_tickets,public.support_messages,public.donation_campaigns,
  public.campaign_budget_allocations,public.expenses,public.chat_shifts,public.chat_presence,public.chat_sessions,public.chat_messages to authenticated;
grant select,insert,update,delete on public.poll_responses to service_role;
grant all on public.cultural_projects,public.project_members,public.project_tasks,public.content_submissions,public.content_versions,public.content_reviews,
  public.polls,public.poll_questions,public.poll_options,public.poll_responses,public.support_tickets,public.support_messages,
  public.donation_campaigns,public.campaign_budget_allocations,public.expenses,public.chat_shifts,public.chat_presence,public.chat_sessions,public.chat_messages to service_role;

create policy "Published projects are public" on public.cultural_projects for select to anon,authenticated using (status in ('active','completed') or private.has_permission('project.view','global',null));
create policy "Authorized project managers manage projects" on public.cultural_projects for all to authenticated using (private.has_permission('project.manage_team','global',null) or private.has_permission('project.manage_team','department',department_id)) with check (private.has_permission('project.manage_team','global',null) or private.has_permission('project.manage_team','department',department_id));
create policy "Members request project participation" on public.project_members for insert to authenticated with check (user_id=(select auth.uid()) and status='requested' and member_role='member');
create policy "Users and managers read project membership" on public.project_members for select to authenticated using (user_id=(select auth.uid()) or private.has_permission('project.manage_team','global',null));
create policy "Project managers decide participation" on public.project_members for update to authenticated using (exists(select 1 from public.cultural_projects p where p.id=project_id and (private.has_permission('project.manage_team','global',null) or private.has_permission('project.manage_team','department',p.department_id)))) with check (exists(select 1 from public.cultural_projects p where p.id=project_id and (private.has_permission('project.manage_team','global',null) or private.has_permission('project.manage_team','department',p.department_id))));
create policy "Members see own project tasks" on public.project_tasks for select to authenticated using (assigned_to=(select auth.uid()) or private.has_permission('project.manage_team','global',null));
create policy "Project managers manage tasks" on public.project_tasks for all to authenticated using (exists(select 1 from public.cultural_projects p where p.id=project_id and (private.has_permission('project.manage_team','global',null) or private.has_permission('project.manage_team','department',p.department_id)))) with check (exists(select 1 from public.cultural_projects p where p.id=project_id and (private.has_permission('project.manage_team','global',null) or private.has_permission('project.manage_team','department',p.department_id))) and created_by=(select auth.uid()));
create policy "Members update their assigned tasks" on public.project_tasks for update to authenticated using (assigned_to=(select auth.uid())) with check (assigned_to=(select auth.uid()) and status in ('todo','in_progress','blocked','done'));
create policy "Authors and reviewers access content" on public.content_submissions for select to authenticated using (author_id=(select auth.uid()) or private.has_permission('article.review','global',null) or private.has_permission('article.review','department',department_id));
create policy "Authors create content drafts" on public.content_submissions for insert to authenticated with check (author_id=(select auth.uid()) and status='draft');
create policy "Authors and reviewers update workflow" on public.content_submissions for update to authenticated using (author_id=(select auth.uid()) or private.has_permission('article.review','global',null) or private.has_permission('article.review','department',department_id)) with check (author_id=(select auth.uid()) or private.has_permission('article.review','global',null) or private.has_permission('article.review','department',department_id));
create policy "Submission participants read versions" on public.content_versions for select to authenticated using (exists(select 1 from public.content_submissions s where s.id=submission_id and (s.author_id=(select auth.uid()) or private.has_permission('article.review','global',null) or private.has_permission('article.review','department',s.department_id))));
create policy "Submission participants add versions" on public.content_versions for insert to authenticated with check (created_by=(select auth.uid()) and exists(select 1 from public.content_submissions s where s.id=submission_id and (s.author_id=(select auth.uid()) or private.has_permission('article.review','global',null) or private.has_permission('article.review','department',s.department_id))));
create policy "Submission participants read reviews" on public.content_reviews for select to authenticated using (reviewer_id=(select auth.uid()) or exists(select 1 from public.content_submissions s where s.id=submission_id and s.author_id=(select auth.uid())));
create policy "Authorized reviewers add reviews" on public.content_reviews for insert to authenticated with check (reviewer_id=(select auth.uid()) and exists(select 1 from public.content_submissions s where s.id=submission_id and (private.has_permission('article.review','global',null) or private.has_permission('article.review','department',s.department_id)) and s.author_id<>(select auth.uid())));
create policy "Published polls are public" on public.polls for select to anon,authenticated using ((status='active' and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())) or created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null) or private.has_permission('poll.approve','department',department_id));
create policy "Poll authors create drafts" on public.polls for insert to authenticated with check (created_by=(select auth.uid()) and status='draft' and (private.has_permission('poll.create','global',null) or private.has_permission('poll.create','department',department_id)));
create policy "Poll managers edit polls" on public.polls for update to authenticated using (created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null) or private.has_permission('poll.approve','department',department_id)) with check (created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null) or private.has_permission('poll.approve','department',department_id));
create policy "Questions of visible polls are readable" on public.poll_questions for select to anon,authenticated using (exists(select 1 from public.polls p where p.id=poll_id and ((p.status='active' and (p.starts_at is null or p.starts_at<=now()) and (p.ends_at is null or p.ends_at>now())) or p.created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null))));
create policy "Poll authors manage questions" on public.poll_questions for all to authenticated using (exists(select 1 from public.polls p where p.id=poll_id and (p.created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null)))) with check (exists(select 1 from public.polls p where p.id=poll_id and (p.created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null))));
create policy "Options of visible polls are readable" on public.poll_options for select to anon,authenticated using (exists(select 1 from public.poll_questions q join public.polls p on p.id=q.poll_id where q.id=question_id and ((p.status='active' and (p.starts_at is null or p.starts_at<=now()) and (p.ends_at is null or p.ends_at>now())) or p.created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null))));
create policy "Poll managers manage options" on public.poll_options for all to authenticated using (exists(select 1 from public.poll_questions q join public.polls p on p.id=q.poll_id where q.id=question_id and (p.created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null)))) with check (exists(select 1 from public.poll_questions q join public.polls p on p.id=q.poll_id where q.id=question_id and (p.created_by=(select auth.uid()) or private.has_permission('poll.approve','global',null))));
create policy "Users manage their account support tickets" on public.support_tickets for all to authenticated using (user_id=(select auth.uid()) or (assigned_to=(select auth.uid()) and private.has_permission('support.ticket_assigned','assigned',id::text)) or private.has_permission('ticket.assign','global',null)) with check (user_id=(select auth.uid()) or (private.has_permission('ticket.assign','global',null) and assigned_to is not null));
create policy "Ticket participants read messages" on public.support_messages for select to authenticated using (exists(select 1 from public.support_tickets t where t.id=ticket_id and (t.user_id=(select auth.uid()) or (t.assigned_to=(select auth.uid()) and private.has_permission('support.ticket_assigned','assigned',t.id::text)) or private.has_permission('ticket.assign','global',null))));
create policy "Ticket participants reply" on public.support_messages for insert to authenticated with check (author_id=(select auth.uid()) and exists(select 1 from public.support_tickets t where t.id=ticket_id and ((t.user_id=(select auth.uid()) and not is_staff) or ((t.assigned_to=(select auth.uid()) and private.has_permission('support.ticket_assigned','assigned',t.id::text) or private.has_permission('ticket.assign','global',null)) and is_staff))));
create policy "Active campaigns are public" on public.donation_campaigns for select to anon,authenticated using (status='active' or private.has_permission('donation.view_aggregate','global',null));
create policy "Finance managers manage campaigns" on public.donation_campaigns for all to authenticated using (private.has_permission('donation.view_aggregate','global',null)) with check (private.has_permission('donation.view_aggregate','global',null));
create policy "Finance officers read allocations and expenses" on public.campaign_budget_allocations for select to authenticated using (private.has_permission('donation.view_aggregate','global',null));
create policy "Finance officers propose allocations" on public.campaign_budget_allocations for insert to authenticated with check (created_by=(select auth.uid()) and private.has_permission('transaction.reconcile','global',null));
create policy "Finance officers read expenses" on public.expenses for select to authenticated using (private.has_permission('donation.view_aggregate','global',null));
create policy "Expense submitters create expenses" on public.expenses for insert to authenticated with check (submitted_by=(select auth.uid()) and private.has_permission('transaction.reconcile','global',null));
create policy "Independent finance officers approve expenses" on public.expenses for update to authenticated using (private.has_permission('transaction.approve','global',null) or private.has_permission('transaction.approve','assigned',id::text)) with check ((private.has_permission('transaction.approve','global',null) or private.has_permission('transaction.approve','assigned',id::text)) and approved_by is distinct from submitted_by);
create policy "Chat staff read scheduled shifts" on public.chat_shifts for select to authenticated using (user_id=(select auth.uid()) or private.has_permission('chat.view','global',null));
create policy "Chat managers schedule shifts" on public.chat_shifts for all to authenticated using (private.has_permission('chat.transfer','global',null)) with check (private.has_permission('chat.transfer','global',null) and created_by=(select auth.uid()));
create policy "On duty staff presence is public" on public.chat_presence for select to anon,authenticated using (status='on_duty' and heartbeat_at>now()-interval '2 minutes');
create policy "Staff update own presence" on public.chat_presence for all to authenticated using (user_id=(select auth.uid()) and private.has_permission('chat.reply_assigned','assigned',coalesce(shift_id::text,'presence'))) with check (user_id=(select auth.uid()) and private.has_permission('chat.reply_assigned','assigned',coalesce(shift_id::text,'presence')));
create policy "Assigned staff and admins read sessions" on public.chat_sessions for select to authenticated using ((assigned_to=(select auth.uid()) and private.has_permission('chat.reply_assigned','assigned',id::text)) or private.has_permission('chat.reply_assigned','global',null));
create policy "Assigned staff and admins update sessions" on public.chat_sessions for update to authenticated using (assigned_to=(select auth.uid()) or private.has_permission('chat.transfer','global',null)) with check (assigned_to=(select auth.uid()) or private.has_permission('chat.transfer','global',null));
create policy "Staff read assigned chat messages" on public.chat_messages for select to authenticated using (exists(select 1 from public.chat_sessions s where s.id=session_id and ((s.assigned_to=(select auth.uid()) and private.has_permission('chat.reply_assigned','assigned',s.id::text)) or private.has_permission('chat.reply_assigned','global',null))) and (not is_internal or private.has_permission('chat.internal_note','assigned',session_id::text) or private.has_permission('chat.internal_note','global',null)));
create policy "Staff add assigned chat messages" on public.chat_messages for insert to authenticated with check (author_kind='staff' and author_id=(select auth.uid()) and exists(select 1 from public.chat_sessions s where s.id=session_id and ((s.assigned_to=(select auth.uid()) and private.has_permission('chat.reply_assigned','assigned',s.id::text)) or private.has_permission('chat.reply_assigned','global',null))) and (not is_internal or private.has_permission('chat.internal_note','assigned',session_id::text) or private.has_permission('chat.internal_note','global',null)));

do $$ declare t text; begin foreach t in array array['cultural_projects','project_members','project_tasks','content_submissions','polls','support_tickets','donation_campaigns','expenses','chat_presence','chat_sessions'] loop
  execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()',t);
end loop; end $$;

comment on table public.poll_responses is 'Individual responses and voter hashes are service-role only; analytics must return aggregates with disclosed sample limits.';
comment on table public.chat_presence is 'Only a fresh on-duty heartbeat represents online availability; stale states are never displayed as live.';
comment on table public.donation_campaigns is 'Only verified campaign amounts and expenses may be presented as fundraising results; no payment credentials are stored.';
commit;
