create policy "Admin allowlist is only available to the signup trigger"
  on public.admin_allowlist for all to anon, authenticated
  using (false)
  with check (false);
