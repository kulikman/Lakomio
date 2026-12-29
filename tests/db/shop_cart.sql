begin;
insert into auth.users(id) select ('40000000-0040-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,4) n;
insert into public.user_roles(user_id,role) values
 ('40000000-0040-4000-8000-000000000001','seller'),('40000000-0040-4000-8000-000000000002','buyer'),
 ('40000000-0040-4000-8000-000000000003','buyer'),('40000000-0040-4000-8000-000000000004','seller') on conflict do nothing;
insert into public.user_consents(user_id,consent_type,document_version)
 select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '40000000-0040-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
 select '40000000-0040-4000-8001-000000000001','40000000-0040-4000-8000-000000000001','cart-test',id,'Корзина тест','verified',now() from public.cities where name='Волгоград';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
 select '40000000-0040-4000-8001-000000000002','40000000-0040-4000-8000-000000000004','other-cart',id,'Другой мастер','verified',now() from public.cities where name='Волгоград';
insert into public.products(id,seller_id,slug,title,description,price_kopecks,lead_time_hours,status,published_at) values
 ('40000000-0040-4000-8002-000000000001','40000000-0040-4000-8001-000000000001','mochi','Моти','Нежные моти с ягодной начинкой',10000,0,'published',now()),
 ('40000000-0040-4000-8002-000000000002','40000000-0040-4000-8001-000000000001','croissant','Круассан','Масляный круассан со слоёным тестом',22000,24,'published',now()),
 ('40000000-0040-4000-8002-000000000003','40000000-0040-4000-8001-000000000002','foreign','Чужой','Изделие другой мастерской для проверки',10000,0,'published',now());
insert into public.shop_options(id,product_id,details) values
 ('40000000-0040-4000-8003-000000000001','40000000-0040-4000-8002-000000000001','{"filling":"Клубника","weight":180,"portions":3,"unitCount":3,"price":10000,"composition":"Рисовая мука, сливки","allergens":"Молоко","nutrition":null}'),
 ('40000000-0040-4000-8003-000000000002','40000000-0040-4000-8002-000000000002','{"filling":"Классический","weight":90,"portions":1,"unitCount":1,"price":22000,"composition":"Мука, масло","allergens":"Глютен, молоко","nutrition":null}'),
 ('40000000-0040-4000-8003-000000000003','40000000-0040-4000-8002-000000000003','{"filling":"Классический","weight":90,"portions":1,"price":22000,"composition":"Мука, масло","allergens":"Молоко","nutrition":null}');
set local role authenticated;
set local "request.jwt.claim.sub"='40000000-0040-4000-8000-000000000001';
do $$ begin
 assert public.save_cart_fulfillment(0,true,'Центр',true,'Волгоград, центр',45000,'yandex_go')='ok';
 assert public.save_cart_fulfillment(0,true,'Центр',true,'Волгоград, центр',45000,'seller')='stale';
 assert public.save_cart_fulfillment(2,true,'Центр',true,'Волгоград, центр',45000,'unknown')='invalid';
 assert not has_function_privilege('anon','public.submit_shop_cart(uuid,text,uuid,uuid,jsonb,integer,date,text,text)','EXECUTE');
 assert not has_function_privilege('authenticated','public.submit_shop_cart(uuid,text,uuid,uuid,jsonb,integer,date,text,text)','EXECUTE');
end $$;
reset role;
do $$ declare x jsonb; result jsonb; args jsonb; order_id uuid; version integer; begin
 select f.version into version from public.shop_fulfillment f where seller_id='40000000-0040-4000-8001-000000000001';
 args:='[{"option":"40000000-0040-4000-8003-000000000001","version":1,"quantity":2},{"option":"40000000-0040-4000-8003-000000000002","version":1,"quantity":3}]';
 result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002','40000000-0040-4000-8004-000000000001','40000000-0040-4000-8001-000000000001',args,version,current_date+40,'delivery','Волгоград, улица Мира, дом 10');
 assert result->>'code'='ok',result::text;
 order_id:=(result->>'id')::uuid;
 select snapshot into x from public.storefront_orders where inquiry_id=order_id;
 assert (x->>'total')::integer=131000 and (x->>'deliveryFee')::integer=45000 and (x->>'productPrice')::integer=86000, x::text;
 assert x->>'carrier'='yandex_go' and jsonb_array_length(x->'items')=2;
 assert (x#>>'{items,0,quantity}')::integer=2 and (x#>>'{items,1,quantity}')::integer=3;
 assert (select portions from public.inquiries where id=order_id)=9;
 assert (select product_id is null and option_id is null from public.storefront_orders where inquiry_id=order_id);
 result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002','40000000-0040-4000-8004-000000000001','40000000-0040-4000-8001-000000000001',jsonb_build_array(args->1,args->0),version,current_date+40,'delivery','Волгоград, улица Мира, дом 10');
 assert result->>'id'=order_id::text and result->>'code'='ok','reordered retry';
 result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002','40000000-0040-4000-8004-000000000001','40000000-0040-4000-8001-000000000001',jsonb_set(args,'{0,quantity}','3'),version,current_date+40,'delivery','Волгоград, улица Мира, дом 10');
 assert result->>'code'='conflict' and result->>'id'=order_id::text;
 for x in select value from jsonb_array_elements('[0,-1,0.5,100]') loop
  result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002',gen_random_uuid(),'40000000-0040-4000-8001-000000000001',jsonb_set(args,'{0,quantity}',x),version,current_date+40,'pickup','');
  assert result->>'code'='invalid',x::text;
 end loop;
 result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002',gen_random_uuid(),'40000000-0040-4000-8001-000000000001',jsonb_set(args,'{0,option}','"40000000-0040-4000-8003-000000000003"'),version,current_date+40,'pickup','');
 assert result->>'code'='missing','cross shop';
 result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002',gen_random_uuid(),'40000000-0040-4000-8001-000000000001',jsonb_set(args,'{0,version}','2'),version,current_date+40,'pickup','');
 assert result->>'code'='stale';
 result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002',gen_random_uuid(),'40000000-0040-4000-8001-000000000001',args,version,current_date,'pickup','');
 assert result->>'code'='too_soon','longest preparation';
 update public.shop_options set details=jsonb_set(details,'{price}','99999'),version=2 where id='40000000-0040-4000-8003-000000000001';
 assert (select (snapshot->>'total')::integer=131000 from public.storefront_orders where inquiry_id=order_id),'immutable';
 result:=public.submit_shop_cart('40000000-0040-4000-8000-000000000002','+79990000002','40000000-0040-4000-8004-000000000001','40000000-0040-4000-8001-000000000001',args,version,current_date+40,'delivery','Волгоград, улица Мира, дом 10');
 assert result->>'code'='ok','retry after price change';
 assert (select count(*)=1 from public.storefront_orders where seller_id='40000000-0040-4000-8001-000000000001');
 update public.inquiries set stage='completed' where id=order_id;
end $$;
set local role authenticated;
set local "request.jwt.claim.sub"='40000000-0040-4000-8000-000000000002';
do $$ declare review_id uuid; begin
 assert (select count(*)=1 from public.storefront_orders where seller_id='40000000-0040-4000-8001-000000000001');
 review_id:=public.start_shop_review((select inquiry_id from public.storefront_orders where seller_id='40000000-0040-4000-8001-000000000001'));
 assert review_id is not null;
 assert public.publish_shop_review(review_id,5,'Все три изделия понравились')='ok';
 assert (select product_id is null from public.shop_reviews where shop_reviews.id=review_id);
end $$;
set local "request.jwt.claim.sub"='40000000-0040-4000-8000-000000000003';
do $$ begin assert (select count(*)=0 from public.storefront_orders where seller_id='40000000-0040-4000-8001-000000000001'); end $$;
reset role;
set local role anon;
do $$ declare x jsonb; begin
 x:=public.public_shop_reviews('40000000-0040-4000-8001-000000000001');
 assert (x->>'count')::integer=1 and jsonb_array_length(x->'products')=0;
end $$;
reset role;
rollback;
