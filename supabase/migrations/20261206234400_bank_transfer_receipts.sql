begin;

alter table public.support_requests
  add column if not exists receipt_path text,
  add column if not exists receipt_uploaded_at timestamptz;

create index if not exists support_requests_receipt_review_idx
  on public.support_requests(created_at desc)
  where receipt_path is not null;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values (
  'payment-receipts',
  'payment-receipts',
  false,
  8388608,
  array['image/jpeg','image/png','image/webp','application/pdf']
)
on conflict (id) do update
set public=false,
    file_size_limit=8388608,
    allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];

drop policy if exists "Donors upload their own payment receipts" on storage.objects;
create policy "Donors upload their own payment receipts"
on storage.objects for insert to authenticated
with check (
  bucket_id='payment-receipts'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists (
    select 1 from public.support_requests sr
    where sr.id::text=(storage.foldername(name))[2]
      and sr.user_id=(select auth.uid())
      and sr.payment_status='awaiting_transfer'
  )
);

drop policy if exists "Donors replace their own payment receipts" on storage.objects;
create policy "Donors replace their own payment receipts"
on storage.objects for update to authenticated
using (
  bucket_id='payment-receipts'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists (
    select 1 from public.support_requests sr
    where sr.id::text=(storage.foldername(name))[2]
      and sr.user_id=(select auth.uid())
      and sr.payment_status='awaiting_transfer'
  )
)
with check (
  bucket_id='payment-receipts'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists (
    select 1 from public.support_requests sr
    where sr.id::text=(storage.foldername(name))[2]
      and sr.user_id=(select auth.uid())
      and sr.payment_status='awaiting_transfer'
  )
);

drop policy if exists "Admins read payment receipts" on storage.objects;
create policy "Admins read payment receipts"
on storage.objects for select to authenticated
using (
  bucket_id='payment-receipts'
  and exists (
    select 1 from public.user_roles r
    where r.user_id=(select auth.uid()) and r.role='admin'
  )
);

drop policy if exists "Admins delete payment receipts" on storage.objects;
create policy "Admins delete payment receipts"
on storage.objects for delete to authenticated
using (
  bucket_id='payment-receipts'
  and exists (
    select 1 from public.user_roles r
    where r.user_id=(select auth.uid()) and r.role='admin'
  )
);

create or replace function public.attach_support_receipt(
  p_request_id uuid,
  p_receipt_path text
) returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_prefix text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  v_prefix := v_uid::text || '/' || p_request_id::text || '/';
  if p_receipt_path is null or left(p_receipt_path, length(v_prefix)) <> v_prefix then
    raise exception 'Invalid receipt path';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id='payment-receipts' and o.name=p_receipt_path
  ) then
    raise exception 'Receipt file not found';
  end if;
  update public.support_requests
  set receipt_path=p_receipt_path, receipt_uploaded_at=now(), payment_status='under_review'
  where id=p_request_id
    and user_id=v_uid
    and payment_status='awaiting_transfer';
  if not found then
    raise exception 'Support request cannot be updated';
  end if;
end;
$$;

revoke all on function public.attach_support_receipt(uuid,text) from public, anon;
grant execute on function public.attach_support_receipt(uuid,text) to authenticated;

commit;
