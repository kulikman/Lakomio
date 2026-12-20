-- Owner-only queries keep the public catalog's RLS unchanged.
alter table public.product_photos add column managed boolean not null default false;
revoke insert,update,delete,truncate on public.products,public.product_photos from anon,authenticated;

create function public.workshop_id(actor uuid) returns uuid language sql stable security definer set search_path='' as $$
 select s.id from public.sellers s
 join public.cities c on c.id=s.city_id and c.active
 join public.user_roles r on r.user_id=s.profile_id and r.role='seller'
 where s.profile_id=actor and s.status='verified'
 and (select count(distinct consent_type) from public.user_consents where user_id=actor
 and consent_type in ('terms','personal_data') and document_version='2026-12-13')=2;
$$;
revoke all on function public.workshop_id(uuid) from public,anon,authenticated;

create function public.my_items() returns setof public.products language sql stable security definer set search_path='' as $$
 select * from public.products where seller_id=public.workshop_id(auth.uid());
$$;
create function public.my_photos() returns setof public.product_photos language sql stable security definer set search_path='' as $$
 select f.* from public.product_photos f join public.products p on p.id=f.product_id where p.seller_id=public.workshop_id(auth.uid());
$$;

create function public.save_item(p_id uuid,p_title text,p_description text,p_price bigint,p_hours integer,p_weight integer,p_portions integer,p_token uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); result uuid;
begin
 if shop is null or p_price>1000000000 then return null; end if;
 if p_id is null then
   -- Slugs already have a unique (seller_id,slug) constraint. Keep one per submission.
   if p_token is null then return null; end if;
   insert into public.products(seller_id,slug,title,description,price_kopecks,lead_time_hours,weight_grams,portions)
   values(shop,p_token::text,btrim(p_title),btrim(p_description),p_price,p_hours,p_weight,p_portions)
   on conflict(seller_id,slug) do nothing returning id into result;
   if result is null then
     select id into result from public.products where seller_id=shop and slug=p_token::text
       and title=btrim(p_title) and description=btrim(p_description) and price_kopecks=p_price
       and lead_time_hours=p_hours and weight_grams is not distinct from p_weight
       and portions is not distinct from p_portions;
     return result;
   end if;
 else
   update public.products set title=btrim(p_title),description=btrim(p_description),price_kopecks=p_price,
     lead_time_hours=p_hours,weight_grams=p_weight,portions=p_portions
   where seller_id=shop and id=p_id and status='draft' returning id into result;
 end if;
 if result is not null then
   insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'product.saved','product:'||result);
 end if;
 return result;
end $$;

-- Only the image processor can attach a freshly generated storage object.
create function public.attach_photo(p_actor uuid,p_item uuid,p_photo uuid)
returns text language plpgsql security definer set search_path='' as $$
declare label text; n int;
begin
 select title into label from public.products where id=p_item and seller_id=public.workshop_id(p_actor) and status='draft' for update;
 if not found then return 'missing'; end if;
 select min(slot) into n from generate_series(0,9) slot where not exists(
   select from public.product_photos where product_id=p_item and position=slot);
 if n is null then return 'limit'; end if;
 insert into public.product_photos(id,product_id,alt,storage_path,position,managed)
 values(p_photo,p_item,label,'products/'||p_item||'/'||p_photo||'.webp',n,true);
 insert into public.audit_logs(user_id,action,resource) values(p_actor,'product.photo_added','photo:'||p_photo);
 return 'ok';
end $$;
revoke all on function public.attach_photo(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.attach_photo(uuid,uuid,uuid) to service_role;

create function public.change_item(p_item uuid,p_action text,p_photo uuid)
returns text language plpgsql security definer set search_path='' as $$
declare current_status public.product_status; pos int;
begin
 select status into current_status from public.products where id=p_item and seller_id=public.workshop_id(auth.uid()) for update;
 if not found then return 'missing'; end if;
 if p_action='publish' and current_status='draft' then
   if not exists(select from public.product_photos where product_id=p_item) then return 'photo_required'; end if;
   update public.products set status='published',published_at=now() where id=p_item;
 elsif p_action='archive' and current_status in ('draft','published') then
   update public.products set status='archived',published_at=null where id=p_item;
 elsif p_action='restore' and current_status in ('published','archived') then
   update public.products set status='draft',published_at=null where id=p_item;
 elsif p_action in ('cover','remove') and current_status='draft' then
   select position into pos from public.product_photos where id=p_photo and product_id=p_item;
   if not found then return 'missing'; end if;
   if p_action='cover' then
     update public.product_photos set position=case when id=p_photo then 0 else pos end
       where product_id=p_item and (id=p_photo or position=0);
   else
     delete from public.product_photos where product_id=p_item and id=p_photo;
     update public.product_photos set position=position-1 where product_id=p_item and position>pos;
   end if;
 else return 'invalid'; end if;
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),'product.'||p_action,'product:'||p_item,jsonb_build_object('photo',p_photo));
 return 'ok';
end $$;
revoke all on function public.my_items(), public.my_photos(), public.save_item(uuid,text,text,bigint,integer,integer,integer,uuid), public.change_item(uuid,text,uuid) from public,anon;
grant execute on function public.my_items(), public.my_photos(), public.save_item(uuid,text,text,bigint,integer,integer,integer,uuid), public.change_item(uuid,text,uuid) to authenticated;
