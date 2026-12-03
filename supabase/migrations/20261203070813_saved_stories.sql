create table if not exists public.saved_stories (
  user_id uuid not null references auth.users (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

alter table public.saved_stories enable row level security;
revoke all on table public.saved_stories from anon, authenticated;
grant select, insert, delete on table public.saved_stories to authenticated;

create policy "Members read their saved stories"
  on public.saved_stories for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Members save published stories"
  on public.saved_stories for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.posts
      where posts.id = saved_stories.post_id
        and posts.published is true
    )
  );

create policy "Members remove their saved stories"
  on public.saved_stories for delete to authenticated
  using ((select auth.uid()) = user_id);
