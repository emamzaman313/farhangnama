begin;
alter table public.member_bios alter column is_public set default false;
alter table public.member_bios alter column show_public_roles set default false;
update public.member_bios
set is_public = false, show_public_roles = false, updated_at = now();
comment on column public.member_bios.is_public is 'Must be explicitly enabled by the member before the biography is publicly visible.';
comment on column public.member_bios.show_public_roles is 'Must be explicitly enabled by the member before active role badges are publicly visible.';
commit;