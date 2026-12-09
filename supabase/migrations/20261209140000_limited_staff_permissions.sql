begin;
alter table public.roles drop constraint if exists roles_ordinal_check;
alter table public.roles add constraint roles_ordinal_check check (ordinal between 1 and 64);
insert into public.roles (code,ordinal,name,department_id,symbol,badge_label,duties,limitations,appointment_message,is_system,active)
values ('role_64',64,'مدیر رسانه و حمایت مالی','governance','🛠️','🛠️ مدیریت اجرایی محدود','انتشار نمونه‌کارهای بخش حمایت مالی، انتشار روایت تصویری و ویدئویی، مشاهده فهرست عمومی اعضا و ارسال اخطار یا اعلامیه خصوصی.','بدون دسترسی به پنل ادمین کل، مدیریت نقش‌ها، تنظیمات سامانه، داده‌های محرمانه مالی، تراکنش‌ها، بن یا تعلیق حساب‌ها و حذف کاربران.','تبریک! از این پس می‌توانید نمونه‌کارهای بخش حمایت مالی را منتشر کنید، روایت‌های تصویری و ویدئویی را منتشر کنید، فهرست اعضای فرهنگ‌نما را ببینید و اخطار یا اعلامیه خصوصی بفرستید. این دسترسی‌ها محدود و مسئولانه هستند؛ مبارک باشد و درست از آن‌ها استفاده کنید.',true,true)
on conflict(code) do update set name=excluded.name,department_id=excluded.department_id,symbol=excluded.symbol,badge_label=excluded.badge_label,duties=excluded.duties,limitations=excluded.limitations,appointment_message=excluded.appointment_message,active=true,updated_at=now();
insert into public.permissions(code,resource,action,description) values
('donation.showcase.manage','donation','showcase_manage','بارگذاری، ویرایش و انتشار نمونه‌کارهای بخش حمایت مالی'),
('story.publish','story','publish','بارگذاری و انتشار روایت تصویری یا ویدئویی'),
('member.notice.issue','member','notice_issue','ارسال اخطار یا اعلامیه خصوصی به یک عضو')
on conflict(code) do update set resource=excluded.resource,action=excluded.action,description=excluded.description;
insert into public.role_permissions(role_code,permission_code,scope_type,restrictions) values
('role_64','donation.showcase.manage','global','{"delete":false,"finance_data":false}'),
('role_64','story.publish','global','{"delete":false}'),
('role_64','user.profile_limited','global','{"email":false,"auth_sessions":false,"private_activity":false}'),
('role_64','member.notice.issue','global','{"ban":false,"mute":false,"display_mode":"opens","display_limit":1}')
on conflict(role_code,permission_code,scope_type) do update set restrictions=excluded.restrictions;
drop policy if exists "Authorized staff read cultural showcase items" on public.cultural_showcase_items;
create policy "Authorized staff read cultural showcase items" on public.cultural_showcase_items for select to authenticated using(private.has_permission('donation.showcase.manage','global',null));
drop policy if exists "Authorized staff insert cultural showcase items" on public.cultural_showcase_items;
create policy "Authorized staff insert cultural showcase items" on public.cultural_showcase_items for insert to authenticated with check(private.has_permission('donation.showcase.manage','global',null) and created_by=(select auth.uid()));
drop policy if exists "Authorized staff update cultural showcase items" on public.cultural_showcase_items;
create policy "Authorized staff update cultural showcase items" on public.cultural_showcase_items for update to authenticated using(private.has_permission('donation.showcase.manage','global',null)) with check(private.has_permission('donation.showcase.manage','global',null));
drop policy if exists "Authorized staff publish stories" on public.posts;
create policy "Authorized staff publish stories" on public.posts for insert to authenticated with check(private.has_permission('story.publish','global',null) and author_id=(select auth.uid()));
drop policy if exists "Authorized story publishers upload media" on storage.objects;
create policy "Authorized story publishers upload media" on storage.objects for insert to authenticated with check(bucket_id='media' and private.has_permission('story.publish','global',null));
drop policy if exists "Authorized showcase managers read media" on storage.objects;
create policy "Authorized showcase managers read media" on storage.objects for select to authenticated using(bucket_id='cultural-showcase' and private.has_permission('donation.showcase.manage','global',null));
drop policy if exists "Authorized showcase managers upload media" on storage.objects;
create policy "Authorized showcase managers upload media" on storage.objects for insert to authenticated with check(bucket_id='cultural-showcase' and private.has_permission('donation.showcase.manage','global',null));
drop policy if exists "Authorized showcase managers update media" on storage.objects;
create policy "Authorized showcase managers update media" on storage.objects for update to authenticated using(bucket_id='cultural-showcase' and private.has_permission('donation.showcase.manage','global',null)) with check(bucket_id='cultural-showcase' and private.has_permission('donation.showcase.manage','global',null));
commit;