-- Multi-item orders retain the existing private snapshot RLS and inquiry lifecycle.
create or replace function private.valid_shop_option(d jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare key text; n numeric;
begin
 if d is null or not (d ?& array['filling','weight','portions','price','composition','allergens','nutrition']) or jsonb_typeof(d)<>'object' or jsonb_typeof(d->'filling')<>'string'
 or length(btrim(d->>'filling')) not between 1 and 80
 or jsonb_typeof(d->'composition')<>'string' or length(btrim(d->>'composition')) not between 1 and 3000
 or jsonb_typeof(d->'allergens')<>'string' or length(d->>'allergens')>1000 then return false; end if;
 foreach key in array array['weight','portions','price'] loop
  if jsonb_typeof(d->key)<>'number' then return false; end if;
  n:=(d->>key)::numeric;
  if n<>trunc(n) or n<1 or n>(case key when 'weight' then 100000 when 'portions' then 1000 else 1000000000 end) then return false; end if;
 end loop;
 if d ? 'unitCount' and d->'unitCount'<>'null'::jsonb then
  if jsonb_typeof(d->'unitCount')<>'number' then return false; end if;
  n:=(d->>'unitCount')::numeric;
  if n<>trunc(n) or n not between 1 and 1000 then return false; end if;
 end if;
 if d->'nutrition'='null'::jsonb then return true; end if;
 if jsonb_typeof(d->'nutrition')<>'object' then return false; end if;
 foreach key in array array['kcal','protein','fat','carbs'] loop
  if jsonb_typeof(d#>array['nutrition',key])<>'number' then return false; end if;
  n:=(d#>>array['nutrition',key])::numeric;
  if n<0 or n>(case when key='kcal' then 1000 else 100 end) then return false; end if;
 end loop;
 return d ?& array['filling','weight','portions','price','composition','allergens','nutrition'];
exception when others then return false;
end $$;
revoke all on function private.valid_shop_option(jsonb) from public,anon,authenticated;

drop index public.shop_options_choice;
create unique index shop_options_choice on public.shop_options(product_id,(details->>'filling'),((details->>'weight')::integer),(coalesce((details->>'unitCount')::integer,0))) where active;
alter table public.shop_fulfillment add column delivery_carrier text not null default 'seller' check(delivery_carrier in ('seller','yandex_go'));
alter table public.storefront_orders alter column product_id drop not null, alter column option_id drop not null;
alter table public.storefront_orders add constraint snapshot_kind check(
 (product_id is not null and option_id is not null) or
 coalesce(product_id is null and option_id is null and snapshot->>'kind'='cart' and jsonb_typeof(snapshot->'items')='array',false));
alter table public.shop_reviews alter column product_id drop not null;

create function public.save_cart_fulfillment(p_version integer,p_pickup boolean,p_pickup_note text,p_delivery boolean,p_delivery_area text,p_delivery_fee integer,p_carrier text)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); previous public.shop_fulfillment; result text;
begin
 perform 1 from public.sellers where id=shop for update;
 if not found then return 'missing'; end if;
 if p_carrier is null or p_carrier not in ('seller','yandex_go') then return 'invalid'; end if;
 select * into previous from public.shop_fulfillment where seller_id=shop;
 if p_version is distinct from coalesce(previous.version,0) then return 'stale'; end if;
 result:=public.save_shop_fulfillment(p_version,p_pickup,p_pickup_note,p_delivery,p_delivery_area,p_delivery_fee);
 if result<>'ok' then return result; end if;
 update public.shop_fulfillment set delivery_carrier=p_carrier,version=version+1
 where seller_id=shop and delivery_carrier<>p_carrier;
 if found then insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'shop.delivery_carrier_saved','seller:'||shop); end if;
 return 'ok';
end $$;
revoke all on function public.save_cart_fulfillment(integer,boolean,text,boolean,text,integer,text) from public,anon;
grant execute on function public.save_cart_fulfillment(integer,boolean,text,boolean,text,integer,text) to authenticated;

create function public.submit_shop_cart(p_user uuid,p_phone text,p_token uuid,p_seller uuid,p_items jsonb,p_settings_version integer,p_day date,p_method text,p_address text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; selections jsonb; payload jsonb; old public.storefront_orders;
 s public.sellers; p public.products; o public.shop_options; f public.shop_fulfillment;
 n numeric; qty integer; subtotal bigint:=0; fee bigint; total_portions bigint:=0; lead integer:=0;
 entries jsonb:='[]'; snap jsonb; order_id uuid; zone text; availability text; summary text:='';
begin
 if p_user is null or p_token is null or p_seller is null or p_day is null or p_phone is null or p_phone !~ '^\+7[0-9]{10}$'
 or p_method is null or p_method not in ('pickup','delivery') or p_address is null or length(p_address)>500
 or (p_method='delivery' and length(btrim(p_address))<10) or p_items is null or jsonb_typeof(p_items)<>'array' then return jsonb_build_object('code','invalid'); end if;
 if jsonb_array_length(p_items) not between 1 and 20 then return jsonb_build_object('code','invalid'); end if;
 for item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(item)<>'object' or not(item ?& array['option','version','quantity']) or (select count(*) from jsonb_object_keys(item))<>3
   or jsonb_typeof(item->'option')<>'string' or jsonb_typeof(item->'version')<>'number' or jsonb_typeof(item->'quantity')<>'number' then return jsonb_build_object('code','invalid'); end if;
  perform (item->>'option')::uuid;
  n:=(item->>'quantity')::numeric;
  if n<>trunc(n) or n not between 1 and 99 then return jsonb_build_object('code','invalid'); end if;
  n:=(item->>'version')::numeric;
  if n<>trunc(n) or n not between 1 and 2147483646 then return jsonb_build_object('code','invalid'); end if;
 end loop;
 if (select count(distinct (value->>'option')::uuid) from jsonb_array_elements(p_items))<>jsonb_array_length(p_items) then return jsonb_build_object('code','invalid'); end if;
 select jsonb_agg(jsonb_build_object('option',(value->>'option')::uuid,'version',(value->>'version')::integer,'quantity',(value->>'quantity')::integer) order by (value->>'option')::uuid)
 into selections from jsonb_array_elements(p_items);
 payload:=jsonb_build_object('items',selections,'settingsVersion',p_settings_version,'date',p_day,'method',p_method,
  'address',case when p_method='delivery' then btrim(p_address) else '' end,'phone',p_phone,'seller',p_seller);
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||p_token::text,38));
 select so.* into old from public.storefront_orders so join public.inquiries i on i.id=so.inquiry_id
 where i.customer_id=p_user and i.submission_id=p_token;
 if found then
  if old.request=payload then return jsonb_build_object('code','ok','id',old.inquiry_id); end if;
  return jsonb_build_object('code','conflict','id',old.inquiry_id);
 end if;
 select sh.* into s from public.sellers sh join public.cities c on c.id=sh.city_id and c.active
 where sh.id=p_seller and sh.status='verified' for update of sh;
 if s.id is null or public.workshop_id(s.profile_id) is null or s.profile_id=p_user then return jsonb_build_object('code','missing'); end if;
 perform 1 from public.products pr where pr.id in(select so.product_id from public.shop_options so
 where so.id in(select (value->>'option')::uuid from jsonb_array_elements(selections))) order by pr.id for share;
 perform 1 from public.shop_options so where so.id in(select (value->>'option')::uuid from jsonb_array_elements(selections)) order by so.id for share;
 select * into f from public.shop_fulfillment where seller_id=s.id for share;
 if f.seller_id is null or f.version is distinct from p_settings_version or (p_method='pickup' and not f.pickup) or (p_method='delivery' and not f.delivery) then return jsonb_build_object('code','stale'); end if;
 if (select count(distinct consent_type) from public.user_consents where user_id=p_user
 and document_version='2026-12-13' and consent_type in ('terms','personal_data'))<>2 then return jsonb_build_object('code','consent'); end if;
 for item in select value from jsonb_array_elements(selections) loop
  select * into o from public.shop_options where id=(item->>'option')::uuid;
  if not found then return jsonb_build_object('code','missing'); end if;
  select * into p from public.products where id=o.product_id;
  if p.seller_id<>s.id or p.status<>'published' or not o.active then return jsonb_build_object('code','missing'); end if;
  if o.version<>(item->>'version')::integer then return jsonb_build_object('code','stale'); end if;
  qty:=(item->>'quantity')::integer;
  subtotal:=subtotal+(o.details->>'price')::bigint*qty;
  total_portions:=total_portions+(o.details->>'portions')::bigint*qty;
  if subtotal>1000000000 or total_portions>1000 then return jsonb_build_object('code','invalid'); end if;
  lead:=greatest(lead,p.lead_time_hours);
  summary:=summary||case when summary='' then '' else '; ' end||p.title||' × '||qty;
  entries:=entries||jsonb_build_array(jsonb_build_object('product',p.id,'option',o.id,'title',p.title,'filling',o.details->'filling',
   'weight',o.details->'weight','portions',o.details->'portions','unitCount',o.details->'unitCount','quantity',qty,
   'unitPrice',o.details->'price','lineTotal',(o.details->>'price')::bigint*qty,
   'label',jsonb_build_object('product_id',p.id,'composition',o.details->'composition','allergens',o.details->'allergens','nutrition',o.details->'nutrition')));
 end loop;
 select timezone into zone from public.cities where id=s.city_id;
 if p_day<(now() at time zone zone)::date+ceil(lead/24.0)::integer then return jsonb_build_object('code','too_soon'); end if;
 availability:=private.booking_status(s.id,p_day);
 if availability<>'open' then return jsonb_build_object('code',availability); end if;
 fee:=case when p_method='delivery' then f.delivery_fee else 0 end;
 if subtotal+fee>1000000000 then return jsonb_build_object('code','invalid'); end if;
 snap:=jsonb_build_object('kind','cart','title','Заказ с витрины','items',entries,'productPrice',subtotal,'deliveryFee',fee,'total',subtotal+fee,
  'method',p_method,'carrier',f.delivery_carrier,'location',case when p_method='delivery' then f.delivery_area||': '||btrim(p_address) else f.pickup_note end,'date',p_day);
 insert into public.inquiries(seller_id,customer_id,submission_id,phone,event_date,portions,budget_rub,brief)
 values(s.id,p_user,p_token,p_phone,p_day,total_portions::integer,null,left(summary||'. Полная стоимость '||round((subtotal+fee)/100.0,2)||' ₽. Все позиции в снимке покупки.',1000)) returning id into order_id;
 insert into public.storefront_orders(inquiry_id,seller_id,buyer_id,product_id,option_id,request,snapshot)
 values(order_id,s.id,p_user,
  case when jsonb_array_length(entries)=1 then (entries#>>'{0,product}')::uuid else null end,
  case when jsonb_array_length(entries)=1 then (entries#>>'{0,option}')::uuid else null end,payload,snap);
 insert into public.audit_logs(user_id,action,resource) values(p_user,'shop.cart_submitted','inquiry:'||order_id);
 return jsonb_build_object('code','ok','id',order_id);
exception when invalid_text_representation or numeric_value_out_of_range then return jsonb_build_object('code','invalid');
end $$;
revoke all on function public.submit_shop_cart(uuid,text,uuid,uuid,jsonb,integer,date,text,text) from public,anon,authenticated;
grant execute on function public.submit_shop_cart(uuid,text,uuid,uuid,jsonb,integer,date,text,text) to service_role;

create or replace function public.public_shop_reviews(p_seller uuid,p_page integer default 1,p_kind text default 'all') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if p_kind is null or p_kind not in ('all','photo','video') or p_page is null or p_page not between 1 and 10000 or not exists(select from public.sellers s
 join public.cities c on c.id=s.city_id and c.active where s.id=p_seller and s.status='verified') then return null; end if;
 select jsonb_build_object('count',count(*),'rating',round(avg(stars),1),
 'photoCount',count(*) filter(where exists(select from public.shop_review_media m where m.review_id=r.id and m.kind='photo')),
 'videoCount',count(*) filter(where exists(select from public.shop_review_media m where m.review_id=r.id and m.kind='video')))
 into result from public.shop_reviews r where seller_id=p_seller and status='published';
 return result||jsonb_build_object('products',(select coalesce(jsonb_agg(t),'[]') from (
 select product_id,count(*) as count,round(avg(stars),1) as rating from public.shop_reviews
 where seller_id=p_seller and status='published' and product_id is not null group by product_id) t),
 'rows',(select coalesce(jsonb_agg(t),'[]') from (
 select r.id,r.product_id,r.stars,r.body,r.created_at,(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'duration',m.duration) order by m.id),'[]')
 from public.shop_review_media m where m.review_id=r.id) as media from public.shop_reviews r
 where r.seller_id=p_seller and r.status='published' and (p_kind='all' or exists(select from public.shop_review_media m where m.review_id=r.id and m.kind=p_kind)) order by r.created_at desc,r.id limit 20 offset (p_page-1)*20) t));
end $$;
