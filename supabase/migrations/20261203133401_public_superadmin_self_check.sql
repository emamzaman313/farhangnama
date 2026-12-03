create or replace function public.is_site_superadmin()
returns boolean
language sql
stable
set search_path = ''
as $$ select private.is_site_superadmin(); $$;
revoke all on function public.is_site_superadmin() from public, anon;
grant execute on function public.is_site_superadmin() to authenticated;
