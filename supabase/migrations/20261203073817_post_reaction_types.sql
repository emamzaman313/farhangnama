alter table public.post_reactions
  add column reaction_type text not null default 'like'
  check (reaction_type in ('like', 'dislike'));

grant update (reaction_type) on public.post_reactions to authenticated;

create policy "Members can update their own reactions"
  on public.post_reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));