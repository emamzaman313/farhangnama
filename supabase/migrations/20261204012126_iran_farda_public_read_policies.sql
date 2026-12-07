-- Separate public read policies from private reviewer policies.
-- Anonymous readers must never need EXECUTE on internal private-schema admin helpers.
begin;

drop policy if exists "Public and permitted users read future ideas" on public.future_ideas;
create policy "Public ideas are readable"
on public.future_ideas for select to anon, authenticated
using (visibility = 'public' and status = 'published');
create policy "Authors and reviewers read private future ideas"
on public.future_ideas for select to authenticated
using (author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null));

drop policy if exists "Visible idea owners read version history" on public.future_idea_versions;
create policy "Public idea versions are readable"
on public.future_idea_versions for select to anon, authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and i.visibility = 'public' and i.status = 'published'));
create policy "Authors and reviewers read private idea versions"
on public.future_idea_versions for select to authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and (i.author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null))));

drop policy if exists "Visible idea owners read evidence" on public.future_evidence;
create policy "Public idea evidence is readable"
on public.future_evidence for select to anon, authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and i.visibility = 'public' and i.status = 'published'));
create policy "Authors and reviewers read private idea evidence"
on public.future_evidence for select to authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and (i.author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null))));

drop policy if exists "Public ideas expose public comments" on public.future_comments;
create policy "Public comments on published ideas are readable"
on public.future_comments for select to anon, authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and i.visibility = 'public' and i.status = 'published'));
create policy "Authors and reviewers read private idea comments"
on public.future_comments for select to authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and (i.author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null))));

commit;
