-- Reduce permissive-policy overlap while retaining anonymous public reads.
begin;
drop policy if exists "Public ideas are readable" on public.future_ideas;
create policy "Public ideas are readable" on public.future_ideas for select to anon
using (visibility = 'public' and status = 'published');
drop policy if exists "Authors and reviewers read private future ideas" on public.future_ideas;
create policy "Authenticated users read permitted future ideas" on public.future_ideas for select to authenticated
using ((visibility = 'public' and status = 'published') or author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null));

drop policy if exists "Public idea versions are readable" on public.future_idea_versions;
create policy "Public idea versions are readable" on public.future_idea_versions for select to anon
using (exists (select 1 from public.future_ideas i where i.id = idea_id and i.visibility = 'public' and i.status = 'published'));
drop policy if exists "Authors and reviewers read private idea versions" on public.future_idea_versions;
create policy "Authenticated users read permitted idea versions" on public.future_idea_versions for select to authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and ((i.visibility = 'public' and i.status = 'published') or i.author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null))));

drop policy if exists "Public idea evidence is readable" on public.future_evidence;
create policy "Public idea evidence is readable" on public.future_evidence for select to anon
using (exists (select 1 from public.future_ideas i where i.id = idea_id and i.visibility = 'public' and i.status = 'published'));
drop policy if exists "Authors and reviewers read private idea evidence" on public.future_evidence;
create policy "Authenticated users read permitted idea evidence" on public.future_evidence for select to authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and ((i.visibility = 'public' and i.status = 'published') or i.author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null))));

drop policy if exists "Public comments on published ideas are readable" on public.future_comments;
create policy "Public comments on published ideas are readable" on public.future_comments for select to anon
using (exists (select 1 from public.future_ideas i where i.id = idea_id and i.visibility = 'public' and i.status = 'published'));
drop policy if exists "Authors and reviewers read private idea comments" on public.future_comments;
create policy "Authenticated users read permitted idea comments" on public.future_comments for select to authenticated
using (exists (select 1 from public.future_ideas i where i.id = idea_id and ((i.visibility = 'public' and i.status = 'published') or i.author_id = (select auth.uid()) or private.is_site_superadmin() or private.has_permission('future_idea.review', 'global', null))));
commit;
