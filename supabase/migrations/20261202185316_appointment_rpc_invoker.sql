begin;
alter function public.get_my_role_appointments() security invoker;
create policy "Signed-in users can read role permission catalog" on public.role_permissions
  for select to authenticated using (true);
commit;
