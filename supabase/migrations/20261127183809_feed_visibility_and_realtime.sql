grant select on public.user_roles to anon;
grant select on public.post_reactions to anon;

drop policy "Public can read visible comments" on public.comments;
create policy "Public can read visible and own comments"
  on public.comments for select to anon, authenticated
  using (
    visible
    or user_id = (select auth.uid())
    or exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'admin'
    )
  );

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['posts', 'site_settings'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      exception
        when duplicate_object then null;
      end;
    end loop;
  end if;
end
$$;
