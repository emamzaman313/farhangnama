begin;
create table public.print_support_catalog (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 item_type text not null check (item_type in ('paper','banner')),
 size_code text not null,
 size_label text not null,
 title text not null,
 description text not null default '',
 print_mode text not null check (print_mode in ('mono','color','full_color')),
 unit_label text not null default 'عدد',
 unit_price_toman bigint not null default 0 check (unit_price_toman >= 0),
 is_active boolean not null default false,
 sort_order integer not null default 100,
 created_by uuid references auth.users(id) on delete set null,
 updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index print_support_catalog_public_order_idx on public.print_support_catalog(is_active,sort_order,item_type,size_code);
alter table public.print_support_catalog enable row level security;
grant select on public.print_support_catalog to anon,authenticated;
grant insert,update on public.print_support_catalog to authenticated;
create policy "Public can read active priced print items" on public.print_support_catalog
 for select to anon,authenticated using (is_active=true and unit_price_toman>0);
create policy "Finance managers can read all print items" on public.print_support_catalog
 for select to authenticated using (private.has_permission('donation.view_aggregate','global',null));
create policy "Finance managers create print items" on public.print_support_catalog
 for insert to authenticated with check (private.has_permission('donation.view_aggregate','global',null) and created_by=(select auth.uid()));
create policy "Finance managers update print items" on public.print_support_catalog
 for update to authenticated using (private.has_permission('donation.view_aggregate','global',null))
 with check (private.has_permission('donation.view_aggregate','global',null));
create trigger set_print_support_catalog_updated_at before update on public.print_support_catalog
 for each row execute function private.set_updated_at();
create trigger audit_print_support_catalog_changes after insert or update on public.print_support_catalog
 for each row execute function private.log_finance_change();

insert into public.print_support_catalog(code,item_type,size_code,size_label,title,description,print_mode,unit_label,unit_price_toman,is_active,sort_order)
values
 ('paper-a5-mono','paper','A5','A5','تراکت A5 سیاه‌وسفید','چاپ یک‌رو روی کاغذ A5','mono','برگ',0,false,10),
 ('paper-a5-color','paper','A5','A5','تراکت A5 رنگی','چاپ رنگی یک‌رو روی کاغذ A5','color','برگ',0,false,11),
 ('paper-a4-mono','paper','A4','A4','تراکت A4 سیاه‌وسفید','چاپ یک‌رو روی کاغذ A4','mono','برگ',0,false,20),
 ('paper-a4-color','paper','A4','A4','تراکت A4 رنگی','چاپ رنگی یک‌رو روی کاغذ A4','color','برگ',0,false,21),
 ('paper-a3-mono','paper','A3','A3','تراکت A3 سیاه‌وسفید','چاپ یک‌رو روی کاغذ A3','mono','برگ',0,false,30),
 ('paper-a3-color','paper','A3','A3','تراکت A3 رنگی','چاپ رنگی یک‌رو روی کاغذ A3','color','برگ',0,false,31),
 ('banner-50x70','banner','50x70','۵۰ × ۷۰ سانتی‌متر','بنر ۵۰ × ۷۰','چاپ تمام‌رنگی بنر در ابعاد ۵۰ × ۷۰ سانتی‌متر','full_color','عدد',0,false,70),
 ('banner-70x100','banner','70x100','۷۰ × ۱۰۰ سانتی‌متر','بنر ۷۰ × ۱۰۰','چاپ تمام‌رنگی بنر در ابعاد ۷۰ × ۱۰۰ سانتی‌متر','full_color','عدد',0,false,80),
 ('banner-100x200','banner','100x200','۱۰۰ × ۲۰۰ سانتی‌متر','بنر ۱۰۰ × ۲۰۰','چاپ تمام‌رنگی بنر در ابعاد ۱۰۰ × ۲۰۰ سانتی‌متر','full_color','عدد',0,false,90)
on conflict(code) do nothing;

alter table public.support_requests
 add column if not exists campaign_id uuid references public.donation_campaigns(id) on delete set null,
 add column if not exists items_snapshot jsonb not null default '[]'::jsonb;
do $$
begin
 if not exists(select 1 from pg_constraint where conrelid='public.support_requests'::regclass and conname='support_requests_items_snapshot_array') then
  alter table public.support_requests add constraint support_requests_items_snapshot_array check(jsonb_typeof(items_snapshot)='array');
 end if;
end $$;
create index if not exists support_requests_campaign_created_idx on public.support_requests(campaign_id,created_at desc) where campaign_id is not null;

create or replace function public.create_print_support_request(
 p_items jsonb,
 p_donor_name text default null,
 p_message text default '',
 p_transfer_reference text default '',
 p_campaign_id uuid default null
) returns uuid
language plpgsql security invoker set search_path=''
as $$
declare
 v_line jsonb; v_item record; v_item_id uuid; v_quantity integer;
 v_line_total numeric; v_total numeric:=0; v_snapshot jsonb:='[]'::jsonb; v_request_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>20 then
  raise exception 'Select between 1 and 20 print items';
 end if;
 if p_campaign_id is not null and not exists(select 1 from public.donation_campaigns where id=p_campaign_id and status='active') then
  raise exception 'Selected campaign is not active';
 end if;
 for v_line in select value from jsonb_array_elements(p_items) as lines(value)
 loop
  begin v_item_id:=(v_line->>'id')::uuid; exception when others then raise exception 'Invalid print item'; end;
  if coalesce(v_line->>'quantity','') !~ '^[1-9][0-9]{0,3}$' then raise exception 'Invalid item quantity'; end if;
  v_quantity:=(v_line->>'quantity')::integer;
  select id,code,item_type,size_label,title,print_mode,unit_label,unit_price_toman into v_item
   from public.print_support_catalog where id=v_item_id and is_active=true and unit_price_toman>0;
  if not found then raise exception 'A selected print item is unavailable'; end if;
  v_line_total:=v_item.unit_price_toman::numeric*v_quantity;
  if v_line_total>9000000000000000 or v_total+v_line_total>9000000000000000 then raise exception 'Support total is too large'; end if;
  v_total:=v_total+v_line_total;
  v_snapshot:=v_snapshot||jsonb_build_array(jsonb_build_object(
   'id',v_item.id,'code',v_item.code,'title',v_item.title,'item_type',v_item.item_type,
   'size_label',v_item.size_label,'print_mode',v_item.print_mode,'unit_label',v_item.unit_label,
   'unit_price_toman',v_item.unit_price_toman,'quantity',v_quantity,'line_total_toman',v_line_total::bigint
  ));
 end loop;
 if v_total<1000 then raise exception 'Support total must be at least 1000 toman'; end if;
 insert into public.support_requests(user_id,campaign_id,amount_toman,donor_name,message,transfer_reference,payment_status,items_snapshot)
 values((select auth.uid()),p_campaign_id,v_total::bigint,nullif(left(btrim(coalesce(p_donor_name,'')),120),''),
  left(coalesce(p_message,''),500),left(btrim(coalesce(p_transfer_reference,'')),180),'awaiting_transfer',v_snapshot)
 returning id into v_request_id;
 return v_request_id;
end;
$$;
revoke all on function public.create_print_support_request(jsonb,text,text,text,uuid) from public,anon;
grant execute on function public.create_print_support_request(jsonb,text,text,text,uuid) to authenticated;
commit;
