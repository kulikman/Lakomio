-- Storefront sales reuse inquiries and their existing calendar/confirmation rules.
create function private.valid_shop_option(d jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare key text; n numeric;
begin
 if d is null or not (d ?& array['filling','weight','portions','price','composition','allergens','nutrition']) or jsonb_typeof(d)<>'object' or jsonb_typeof(d->'filling')<>'string'
 or length(btrim(d->>'filling')) not between 1 and 80
 or jsonb_typeof(d->'composition')<>'string' or length(btrim(d->>'composition')) not between 1 and 3000
 or jsonb_typeof(d->'allergens')<>'string' or length(d->>'allergens')>1000 then return false; end if;
 foreach key in array array['weight','portions','price'] loop
  if jsonb_typeof(d->key)<>'number' then return false; end if;
  n:=(d->>key)::numeric;
  if n<>trunc(n) or n<1 or n>(case key when 'weight' then 100000 when 'portions' then 1000 else 1000000000 end)
   or (key='weight' and n<50) then return false; end if;
 end loop;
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

create table public.shop_options(
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products on delete cascade,
 details jsonb not null check(private.valid_shop_option(details) is true),
 active boolean not null default true, version integer not null default 1 check(version>0)
);
create index shop_options_product on public.shop_options(product_id);
create unique index shop_options_choice on public.shop_options(product_id,(details->>'filling'),((details->>'weight')::integer)) where active;
create table public.shop_fulfillment(
 seller_id uuid primary key references public.sellers on delete cascade,
 pickup boolean not null default false, pickup_note text not null default '' check(length(pickup_note)<=500),
 delivery boolean not null default false, delivery_area text not null default '' check(length(delivery_area)<=300),
 delivery_fee integer not null default 0 check(delivery_fee between 0 and 1000000000),
 version integer not null default 1 check(version>0),
 check(not pickup or length(btrim(pickup_note))>=3), check(not delivery or length(btrim(delivery_area))>=3)
);
create table public.storefront_orders(
 inquiry_id uuid primary key references public.inquiries on delete cascade,
 seller_id uuid not null references public.sellers on delete cascade,
 buyer_id uuid not null references auth.users on delete cascade,
 product_id uuid not null references public.products, option_id uuid not null references public.shop_options,
 request jsonb not null, snapshot jsonb not null
);
create table public.shop_reviews(
 id uuid primary key default gen_random_uuid(), inquiry_id uuid not null unique references public.storefront_orders on delete cascade,
 buyer_id uuid not null references auth.users on delete cascade, product_id uuid not null references public.products,
 seller_id uuid not null references public.sellers on delete cascade,
 stars integer check(stars between 1 and 5), body text not null default '' check(length(body)<=3000),
 status text not null default 'draft' check(status in ('draft','published','hidden')),
 created_at timestamptz not null default now(), moderation_reason text,
 check(status='draft' or (stars is not null and length(btrim(body)) between 3 and 3000))
);
create index shop_reviews_public on public.shop_reviews(seller_id,created_at desc) where status='published';
create table public.shop_review_media(
 id uuid primary key, review_id uuid not null references public.shop_reviews on delete cascade,
 kind text not null check(kind in ('photo','video')), duration integer,
 check((kind='photo' and duration is null) or (kind='video' and duration is not null and duration between 1 and 30))
);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('review-media','review-media',false,26214400,array['image/webp','video/mp4']);

alter table public.shop_options enable row level security;
alter table public.shop_fulfillment enable row level security;
alter table public.storefront_orders enable row level security;
alter table public.shop_reviews enable row level security;
alter table public.shop_review_media enable row level security;
revoke all on public.shop_options,public.shop_fulfillment,public.storefront_orders,public.shop_reviews,public.shop_review_media from anon,authenticated;
grant select on public.shop_options,public.shop_fulfillment to anon,authenticated;
grant select on public.storefront_orders,public.shop_reviews to authenticated;
create policy "options_read" on public.shop_options for select using(
 exists(select from public.products p where p.id=product_id and p.status='published' and active));
create policy "fulfillment_read" on public.shop_fulfillment for select using(
 exists(select from public.sellers s join public.cities c on c.id=s.city_id and c.active where s.id=seller_id and s.status='verified'));
create policy "snapshot_read" on public.storefront_orders for select to authenticated using(
 buyer_id=auth.uid() or seller_id=private.current_workshop_id());
create policy "media_via_proxy" on public.shop_review_media for select to anon,authenticated using(false);
create policy "own_review" on public.shop_reviews for select to authenticated using(buyer_id=auth.uid());

create function public.save_shop_option(p_id uuid,p_product uuid,p_version integer,p_details jsonb,p_active boolean)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); old public.shop_options;
begin
 perform 1 from public.products where id=p_product and seller_id=shop and status<>'archived' for update;
 if not found then return 'missing'; end if;
 if p_version is null or p_version<0 or p_id is null or p_active is null or not coalesce(private.valid_shop_option(p_details),false) then return 'invalid'; end if;
 select * into old from public.shop_options where id=p_id for update;
 if found then
  if old.product_id<>p_product then return 'missing'; end if;
  if old.details=p_details and old.active=p_active then return 'ok'; end if;
  if old.version<>p_version then return 'stale'; end if;
  update public.shop_options set details=p_details,active=p_active,version=version+1 where id=p_id;
 else
  if p_version<>0 then return 'stale'; end if;
  if (select count(*) from public.shop_options where product_id=p_product)>=50 then return 'limit'; end if;
  insert into public.shop_options(id,product_id,details,active) values(p_id,p_product,p_details,p_active);
 end if;
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'shop.option_saved','product:'||p_product);
 return 'ok';
end $$;
create function public.save_shop_fulfillment(p_version integer,p_pickup boolean,p_pickup_note text,p_delivery boolean,p_delivery_area text,p_delivery_fee integer)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); old public.shop_fulfillment;
begin
 perform 1 from public.sellers where id=shop for update;
 if not found then return 'missing'; end if;
 if p_version is null or p_version<0 or p_pickup is null or p_delivery is null or p_pickup_note is null or p_delivery_area is null or p_delivery_fee is null
 or length(p_pickup_note)>500 or length(p_delivery_area)>300 or p_delivery_fee not between 0 and 1000000000
 or (p_pickup and length(btrim(p_pickup_note))<3) or (p_delivery and length(btrim(p_delivery_area))<3) then return 'invalid'; end if;
 select * into old from public.shop_fulfillment where seller_id=shop;
 if coalesce(old.version,0)<>p_version then return 'stale'; end if;
 insert into public.shop_fulfillment values(shop,p_pickup,btrim(p_pickup_note),p_delivery,btrim(p_delivery_area),p_delivery_fee,1)
 on conflict(seller_id) do update set pickup=excluded.pickup,pickup_note=excluded.pickup_note,
 delivery=excluded.delivery,delivery_area=excluded.delivery_area,delivery_fee=excluded.delivery_fee,version=shop_fulfillment.version+1;
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'shop.fulfillment_saved','seller:'||shop);
 return 'ok';
end $$;
create function public.my_shop_options(p_product uuid) returns setof public.shop_options
language sql stable security definer set search_path='' as $$
 select o.* from public.shop_options o join public.products p on p.id=o.product_id
 where p.id=p_product and p.seller_id=public.workshop_id(auth.uid());
$$;
-- Authenticated identity and phone are supplied only by the existing trusted server boundary.
create function public.submit_shop_order(p_user uuid,p_phone text,p_token uuid,p_option uuid,p_option_version integer,
 p_settings_version integer,p_day date,p_method text,p_address text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.shop_options; p public.products; s public.sellers; f public.shop_fulfillment;
 old public.storefront_orders; payload jsonb; snap jsonb; order_id uuid; fee bigint; zone text; available text;
begin
 if p_user is null or p_token is null or p_day is null or p_phone is null or p_phone !~ '^\+7[0-9]{10}$'
 or p_method not in ('pickup','delivery') or p_method is null or p_address is null
 or length(p_address)>500 or (p_method='delivery' and length(btrim(p_address))<10) then return jsonb_build_object('code','invalid'); end if;
 -- Same token + same input returns the saved result even after price/date changes.
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||p_token::text,38));
 payload:=jsonb_build_object('option',p_option,'optionVersion',p_option_version,'settingsVersion',p_settings_version,
  'date',p_day,'method',p_method,'address',case when p_method='delivery' then btrim(p_address) else '' end,'phone',p_phone);
 select so.* into old from public.storefront_orders so join public.inquiries i on i.id=so.inquiry_id
 where i.customer_id=p_user and i.submission_id=p_token;
 if found then
  if old.request=payload then return jsonb_build_object('code','ok','id',old.inquiry_id); end if;
  return jsonb_build_object('code','conflict','id',old.inquiry_id);
 end if;
 select * into o from public.shop_options where id=p_option;
 select * into p from public.products where id=o.product_id;
 -- Seller lock shares the established calendar lock order with confirmation/settings.
 select sh.* into s from public.sellers sh join public.cities c on c.id=sh.city_id and c.active
 where sh.id=p.seller_id and sh.status='verified' for update of sh;
 if s.id is null or public.workshop_id(s.profile_id) is null or s.profile_id=p_user
 or p.status<>'published' or not o.active then return jsonb_build_object('code','missing'); end if;
 -- Re-read under locks: concurrent variant/fulfillment edits cannot change the quote mid-submit.
 select * into p from public.products where id=p.id for share;
 select * into o from public.shop_options where id=p_option for share;
 select * into f from public.shop_fulfillment where seller_id=s.id for share;
 if not o.active or p.status<>'published' then return jsonb_build_object('code','missing'); end if;
 if f.seller_id is null or o.version is distinct from p_option_version or f.version is distinct from p_settings_version then return jsonb_build_object('code','stale'); end if;
 if (p_method='pickup' and not f.pickup) or (p_method='delivery' and not f.delivery) then return jsonb_build_object('code','stale'); end if;
 if (select count(distinct consent_type) from public.user_consents where user_id=p_user
 and document_version='2026-12-13' and consent_type in ('terms','personal_data'))<>2 then return jsonb_build_object('code','consent'); end if;
 select timezone into zone from public.cities where id=s.city_id;
 if p_day < (now() at time zone zone)::date+ceil(p.lead_time_hours/24.0)::integer then return jsonb_build_object('code','too_soon'); end if;
 available:=private.booking_status(s.id,p_day);
 if available<>'open' then return jsonb_build_object('code',available); end if;
 fee:=case when p_method='delivery' then f.delivery_fee else 0 end;
 if (o.details->>'price')::bigint+fee>1000000000 then return jsonb_build_object('code','invalid'); end if;
 snap:=jsonb_build_object('title',p.title,'filling',o.details->'filling','weight',o.details->'weight','portions',o.details->'portions',
 'label',jsonb_build_object('product_id',p.id,'composition',o.details->'composition','allergens',o.details->'allergens','nutrition',o.details->'nutrition'),
 'productPrice',o.details->'price','deliveryFee',fee,'total',(o.details->>'price')::bigint+fee,'method',p_method,
 'location',case when p_method='delivery' then f.delivery_area||': '||btrim(p_address) else f.pickup_note end,'date',p_day);
 insert into public.inquiries(seller_id,customer_id,submission_id,phone,event_date,portions,budget_rub,brief)
 values(s.id,p_user,p_token,p_phone,p_day,(o.details->>'portions')::integer,null,
 left(p.title||' · '||(o.details->>'filling')||' · '||(o.details->>'weight')||' г. '||case when p_method='pickup' then 'Самовывоз' else 'Доставка' end||'. Стоимость '||round(((o.details->>'price')::bigint+fee)/100.0,2)::text||' ₽. Параметры в снимке покупки.',1000)) returning id into order_id;
 insert into public.storefront_orders values(order_id,s.id,p_user,p.id,o.id,payload,snap);
 insert into public.audit_logs(user_id,action,resource) values(p_user,'shop.order_submitted','inquiry:'||order_id);
 return jsonb_build_object('code','ok','id',order_id);
end $$;
revoke all on function public.submit_shop_order(uuid,text,uuid,uuid,integer,integer,date,text,text) from public,anon,authenticated;
grant execute on function public.submit_shop_order(uuid,text,uuid,uuid,integer,integer,date,text,text) to service_role;
revoke all on function public.my_shop_options(uuid),public.save_shop_option(uuid,uuid,integer,jsonb,boolean),
 public.save_shop_fulfillment(integer,boolean,text,boolean,text,integer) from public,anon;
grant execute on function public.my_shop_options(uuid),public.save_shop_option(uuid,uuid,integer,jsonb,boolean),
 public.save_shop_fulfillment(integer,boolean,text,boolean,text,integer) to authenticated;

create function public.start_shop_review(p_order uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare so public.storefront_orders; result uuid;
begin
 select o.* into so from public.storefront_orders o join public.inquiries i on i.id=o.inquiry_id
 where o.inquiry_id=p_order and o.buyer_id=auth.uid() and i.stage='completed' for share of i;
 if not found or so.seller_id=public.workshop_id(auth.uid()) then return null; end if;
 insert into public.shop_reviews(inquiry_id,buyer_id,product_id,seller_id)
 values(p_order,auth.uid(),so.product_id,so.seller_id) on conflict(inquiry_id) do nothing;
 select id into result from public.shop_reviews where inquiry_id=p_order and buyer_id=auth.uid();
 return result;
end $$;
create function public.publish_shop_review(p_review uuid,p_stars integer,p_body text) returns text
language plpgsql security definer set search_path='' as $$
declare r public.shop_reviews;
begin
 select * into r from public.shop_reviews where id=p_review and buyer_id=auth.uid() for update;
 if not found then return 'missing'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_body is null or length(btrim(p_body)) not between 3 and 3000 then return 'invalid'; end if;
 if r.status='published' and r.stars=p_stars and r.body=btrim(p_body) then return 'ok'; end if;
 if r.status<>'draft' then return 'closed'; end if;
 if not exists(select from public.inquiries where id=r.inquiry_id and customer_id=auth.uid() and stage='completed') then return 'missing'; end if;
 update public.shop_reviews set stars=p_stars,body=btrim(p_body),status='published',created_at=now() where id=r.id;
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'review.published','review:'||r.id);
 return 'ok';
end $$;
create function public.attach_review_media(p_actor uuid,p_review uuid,p_id uuid,p_kind text,p_duration integer) returns text
language plpgsql security definer set search_path='' as $$
declare r public.shop_reviews;
begin
 select * into r from public.shop_reviews where id=p_review and buyer_id=p_actor and status='draft' for update;
 if not found then return 'missing'; end if;
 if p_kind is null or p_kind not in ('photo','video') or p_id is null
 or (p_kind='photo' and p_duration is not null) or (p_kind='video' and (p_duration is null or p_duration not between 1 and 30)) then return 'invalid'; end if;
 if exists(select from public.shop_review_media where id=p_id and review_id=r.id and kind=p_kind and duration is not distinct from p_duration) then return 'ok'; end if;
 if (select count(*) from public.shop_review_media where review_id=r.id and kind=p_kind)>=(case when p_kind='photo' then 5 else 1 end) then return 'limit'; end if;
 insert into public.shop_review_media values(p_id,r.id,p_kind,p_duration);
 insert into public.audit_logs(user_id,action,resource) values(p_actor,'review.media_added','review:'||r.id);
 return 'ok';
end $$;
create function public.review_media_access(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('review',r.id,'kind',m.kind,'duration',m.duration)
 from public.shop_review_media m join public.shop_reviews r on r.id=m.review_id
 where m.id=p_id and ((r.status='published' and exists(select from public.sellers s
 join public.cities c on c.id=s.city_id and c.active where s.id=r.seller_id and s.status='verified'))
 or r.buyer_id=auth.uid() or exists(select from public.user_roles where user_id=auth.uid() and role in ('moderator','admin')));
$$;
create function public.own_review_media(p_review uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'duration',m.duration) order by m.id),'[]')
 from public.shop_review_media m join public.shop_reviews r on r.id=m.review_id where r.id=p_review and r.buyer_id=auth.uid();
$$;
create function public.public_shop_reviews(p_seller uuid,p_page integer default 1,p_kind text default 'all') returns jsonb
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
 where seller_id=p_seller and status='published' group by product_id) t),
 'rows',(select coalesce(jsonb_agg(t),'[]') from (
 select r.id,r.product_id,r.stars,r.body,r.created_at,(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'duration',m.duration) order by m.id),'[]')
 from public.shop_review_media m where m.review_id=r.id) as media from public.shop_reviews r
 where r.seller_id=p_seller and r.status='published' and (p_kind='all' or exists(select from public.shop_review_media m where m.review_id=r.id and m.kind=p_kind)) order by r.created_at desc,r.id limit 20 offset (p_page-1)*20) t));
end $$;
revoke all on function public.start_shop_review(uuid),public.publish_shop_review(uuid,integer,text),public.own_review_media(uuid) from public,anon;
grant execute on function public.start_shop_review(uuid),public.publish_shop_review(uuid,integer,text),public.own_review_media(uuid) to authenticated;
revoke all on function public.review_media_access(uuid),public.public_shop_reviews(uuid,integer,text) from public;
grant execute on function public.review_media_access(uuid),public.public_shop_reviews(uuid,integer,text) to anon,authenticated;
revoke all on function public.attach_review_media(uuid,uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.attach_review_media(uuid,uuid,uuid,text,integer) to service_role;

create function public.admin_shop_reviews(p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.user_roles where user_id=auth.uid() and role in ('moderator','admin')) then raise insufficient_privilege; end if;
 if p_page is null or p_page not between 1 and 10000 then return '[]'::jsonb; end if;
 return (select coalesce(jsonb_agg(t),'[]') from (
 select r.id,r.stars,r.body,r.status,r.created_at,r.moderation_reason,s.display_name,s.slug,
 (select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'duration',m.duration) order by m.id),'[]') from public.shop_review_media m where m.review_id=r.id) as media
 from public.shop_reviews r join public.sellers s on s.id=r.seller_id where r.status<>'draft'
 order by r.created_at desc,r.id limit 21 offset (p_page-1)*20) t);
end $$;
create function public.admin_moderate_review(p_id uuid,p_from text,p_to text,p_reason text) returns text
language plpgsql security definer set search_path='' as $$
declare r public.shop_reviews;
begin
 if not exists(select from public.user_roles where user_id=auth.uid() and role in ('moderator','admin')) then raise insufficient_privilege; end if;
 if p_reason is null or length(btrim(p_reason)) not between 3 and 1000 or p_to is null or p_to not in ('published','hidden') then return 'invalid'; end if;
 select * into r from public.shop_reviews where id=p_id and status<>'draft' for update;
 if not found then return 'missing'; end if;
 if r.status=p_to and r.moderation_reason=btrim(p_reason) then return 'ok'; end if;
 if r.status is distinct from p_from then return 'stale'; end if;
 update public.shop_reviews set status=p_to,moderation_reason=btrim(p_reason) where id=p_id;
 insert into public.audit_logs(user_id,action,resource,metadata) values(auth.uid(),'review.moderated','review:'||p_id,
 jsonb_build_object('from',r.status,'to',p_to,'reason',btrim(p_reason)));
 return 'ok';
end $$;
revoke all on function public.admin_shop_reviews(integer),public.admin_moderate_review(uuid,text,text,text) from public,anon;
grant execute on function public.admin_shop_reviews(integer),public.admin_moderate_review(uuid,text,text,text) to authenticated;
create function public.remove_shop_review_media(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.shop_review_media; r public.shop_reviews;
begin
 select rv.* into r from public.shop_reviews rv join public.shop_review_media md on md.review_id=rv.id
 where md.id=p_id and rv.buyer_id=auth.uid() and rv.status='draft' for update of rv;
 if not found then return null; end if;
 delete from public.shop_review_media where id=p_id returning * into m;
 return jsonb_build_object('review',r.id,'kind',m.kind);
end $$;
revoke all on function public.remove_shop_review_media(uuid) from public,anon;
grant execute on function public.remove_shop_review_media(uuid) to authenticated;
-- The catalog and storefront must describe the same cheapest available variant.
-- SECURITY INVOKER deliberately retains the public catalog's existing RLS.
create function public.catalog_shop_options(p_products uuid[])
returns table(product_id uuid,price_kopecks bigint,composition text,allergens text,nutrition jsonb)
language sql stable security invoker set search_path='' as $$
 select distinct on (o.product_id) o.product_id,(o.details->>'price')::bigint,
 o.details->>'composition',o.details->>'allergens',nullif(o.details->'nutrition','null'::jsonb)
 from public.shop_options o where o.product_id=any(p_products) and o.active
 and cardinality(p_products) between 1 and 21
 order by o.product_id,(o.details->>'price')::bigint,(o.details->>'weight')::integer,o.id;
$$;
revoke all on function public.catalog_shop_options(uuid[]) from public;
grant execute on function public.catalog_shop_options(uuid[]) to anon,authenticated;
