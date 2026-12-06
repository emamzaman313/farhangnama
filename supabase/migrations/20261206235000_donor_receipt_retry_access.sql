begin;
drop policy if exists "Donors read their own payment receipts" on storage.objects;
create policy "Donors read their own payment receipts"
on storage.objects for select to authenticated
using (
 bucket_id='payment-receipts'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists (
  select 1 from public.support_requests sr
  where sr.id::text=(storage.foldername(name))[2]
    and sr.user_id=(select auth.uid())
 ));
commit;