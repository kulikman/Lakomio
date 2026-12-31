begin;
do $$
declare d jsonb := '{"filling":"Классический","weight":25,"portions":1,"price":18000,"composition":"Миндаль, сахар","allergens":"Орехи","nutrition":null}';
 n numeric;
begin
 assert private.valid_shop_option(d), 'small pastry 25g';
 assert private.valid_shop_option(jsonb_set(d,'{weight}','1')), 'smallest integral weight';
 foreach n in array array[0,-1,0.5,100001] loop
  assert not private.valid_shop_option(jsonb_set(d,'{weight}',to_jsonb(n))), 'invalid small-item weight';
 end loop;
 assert not private.valid_shop_option(jsonb_set(d,'{price}','0')), 'positive price remains required';
 assert not private.valid_shop_option(jsonb_set(d,'{portions}','0')), 'positive portions remain required';
 assert not has_function_privilege('anon','private.valid_shop_option(jsonb)','EXECUTE');
 assert not has_function_privilege('authenticated','private.valid_shop_option(jsonb)','EXECUTE');
end $$;
insert into auth.users(id) select ('38000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,6) n;
insert into public.user_roles(user_id,role) values
 ('38000000-0000-4000-8000-000000000001','seller'),('38000000-0000-4000-8000-000000000002','buyer'),
 ('38000000-0000-4000-8000-000000000003','buyer'),('38000000-0000-4000-8000-000000000004','moderator'),
 ('38000000-0000-4000-8000-000000000006','admin'),('38000000-0000-4000-8000-000000000005','finance'),('38000000-0000-4000-8000-000000000005','support') on conflict do nothing;
insert into public.user_consents(user_id,consent_type,document_version)
 select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '38000000-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
 select '38000000-0000-4000-8001-000000000001','38000000-0000-4000-8000-000000000001','shop-test',id,'Тест магазина','verified',now() from public.cities where name='Волгоград';
insert into public.products(id,seller_id,slug,title,description,price_kopecks,lead_time_hours,status,published_at)
 values('38000000-0000-4000-8002-000000000001','38000000-0000-4000-8001-000000000001','medovik','Медовик','Медовые коржи с нежным кремом',220000,24,'published',now());
set local role authenticated;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000001';
do $$ begin
 assert public.save_shop_fulfillment(0,true,'Центр, место согласуем',true,'Волгоград, центр',45000)='ok';
 assert public.save_shop_fulfillment(0,true,'Центр',false,'',0)='stale';
 assert public.save_shop_fulfillment(null,true,'Центр',false,'',0)='invalid';
 assert public.save_shop_option('38000000-0000-4000-8003-000000000001','38000000-0000-4000-8002-000000000001',0,
 '{"filling":"Вишня","weight":1000,"portions":8,"price":220000,"composition":"Мука, мёд","allergens":"Глютен","nutrition":null}',true)='ok';
 assert public.save_shop_option(gen_random_uuid(),'38000000-0000-4000-8002-000000000001',0,'{"nutrition":null}',true)='invalid';
 assert public.save_shop_option('38000000-0000-4000-8003-000000000001','38000000-0000-4000-8002-000000000001',null,'{}',true)='invalid';
 begin perform public.admin_shop_reviews(); assert false; exception when insufficient_privilege then null; end;
 assert not has_table_privilege('authenticated','public.shop_options','UPDATE');
end $$;
reset role;
set local role anon;
set local "request.jwt.claim.sub"='';
do $$ begin
 assert (select count(*) from public.shop_options)=1;
 assert (select price_kopecks from public.catalog_shop_options(array['38000000-0000-4000-8002-000000000001'::uuid]))=220000;
 assert (select nutrition from public.catalog_shop_options(array['38000000-0000-4000-8002-000000000001'::uuid])) is null;
 assert (select count(*) from public.shop_fulfillment)=1;
 assert not has_table_privilege('anon','public.storefront_orders','SELECT');
 assert not has_function_privilege('anon','public.start_shop_review(uuid)','EXECUTE');
 assert not has_function_privilege('authenticated','public.submit_shop_order(uuid,text,uuid,uuid,integer,integer,date,text,text)','EXECUTE');
end $$;
reset role;
set local role service_role;
do $$ declare args jsonb; result jsonb; begin
 result:=public.submit_shop_order('38000000-0000-4000-8000-000000000002','+79990000002','38000000-0000-4000-8004-000000000001',
 '38000000-0000-4000-8003-000000000001',1,1,current_date+5,'delivery','Волгоград, ул. Мира, 10');
 assert result->>'code'='ok',result::text;
 assert public.submit_shop_order('38000000-0000-4000-8000-000000000002','+79990000002','38000000-0000-4000-8004-000000000001',
 '38000000-0000-4000-8003-000000000001',1,1,current_date+5,'delivery','Волгоград, ул. Мира, 10')=result;
 assert public.submit_shop_order('38000000-0000-4000-8000-000000000002','+79990000002',gen_random_uuid(),
 '38000000-0000-4000-8003-000000000001',9,1,current_date+5,'pickup','')->>'code'='stale';
 assert public.submit_shop_order('38000000-0000-4000-8000-000000000002','+79990000002',gen_random_uuid(),
 '38000000-0000-4000-8003-000000000001',1,1,current_date,'pickup','')->>'code'='too_soon';
 assert (select snapshot->>'total' from public.storefront_orders)='265000';
 assert (select snapshot->>'deliveryFee' from public.storefront_orders)='45000';
end $$;
reset role;
set local role authenticated;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000003';
do $$ begin
 assert not exists(select from public.storefront_orders);
 assert public.start_shop_review((select id from public.inquiries limit 1)) is null;
 assert public.save_shop_fulfillment(1,false,'',false,'',0)='missing';
end $$;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000002';
do $$ begin
 assert (select count(*) from public.storefront_orders)=1;
 assert public.start_shop_review((select inquiry_id from public.storefront_orders)) is null;
end $$;
reset role;
update public.inquiries set stage='completed' where seller_id='38000000-0000-4000-8001-000000000001';
update public.shop_options set details=jsonb_set(details,'{price}','990000'),version=2;
set local role authenticated;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000002';
select public.start_shop_review((select inquiry_id from public.storefront_orders));
reset role;
set local role service_role;
do $$ declare r uuid:=(select id from public.shop_reviews); begin
 assert public.attach_review_media('38000000-0000-4000-8000-000000000003',r,gen_random_uuid(),'photo',null)='missing';
 assert public.attach_review_media('38000000-0000-4000-8000-000000000002',r,'38000000-0000-4000-8005-000000000001','video',3)='ok';
 assert public.attach_review_media('38000000-0000-4000-8000-000000000002',r,gen_random_uuid(),'video',3)='limit';
end $$;
reset role;
set local role anon;
set local "request.jwt.claim.sub"='';
do $$ begin
 assert public.review_media_access('38000000-0000-4000-8005-000000000001') is null;
 assert public.public_shop_reviews('38000000-0000-4000-8001-000000000001')->>'count'='0';
end $$;
reset role;
set local role authenticated;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000002';
do $$ declare r uuid:=(select id from public.shop_reviews); begin
 assert (select snapshot->>'total' from public.storefront_orders)='265000';
 assert public.publish_shop_review(r,5,'Очень вкусный медовик')='ok';
 assert public.start_shop_review((select inquiry_id from public.storefront_orders))=r;
 assert public.publish_shop_review(r,1,'Другой отзыв')='closed';
end $$;
reset role;
set local role anon;
set local "request.jwt.claim.sub"='';
do $$ declare data jsonb:=public.public_shop_reviews('38000000-0000-4000-8001-000000000001'); begin
 assert data->>'count'='1' and data->>'rating'='5.0';
 assert data->>'videoCount'='1';
 assert jsonb_array_length(public.public_shop_reviews('38000000-0000-4000-8001-000000000001',1,'video')->'rows')=1;
 assert jsonb_array_length(public.public_shop_reviews('38000000-0000-4000-8001-000000000001',1,'photo')->'rows')=0;
 assert not (data#>'{rows,0}' ?| array['buyer_id','inquiry_id','phone','address']);
 assert public.review_media_access('38000000-0000-4000-8005-000000000001')->>'kind'='video';
end $$;
reset role;
set local role authenticated;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000005';
do $$ begin
 begin perform public.admin_shop_reviews(); assert false; exception when insufficient_privilege then null; end;
 begin perform public.admin_moderate_review(gen_random_uuid(),'published','hidden','Спам'); assert false; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.user_roles(user_id,role) values('38000000-0000-4000-8000-000000000005','moderator'),('38000000-0000-4000-8000-000000000004','finance');
set local role authenticated;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000005';
do $$ begin assert jsonb_array_length(public.admin_shop_reviews())=1; end $$;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000006';
do $$ begin assert not (public.admin_shop_reviews()->0 ?| array['buyer_id','inquiry_id','phone','address']); end $$;
set local "request.jwt.claim.sub"='38000000-0000-4000-8000-000000000004';
do $$ declare r uuid:=(public.admin_shop_reviews()#>>'{0,id}')::uuid; begin
 assert public.admin_moderate_review(r,'published','hidden','Содержит личные данные')='ok';
 assert public.admin_moderate_review(r,'published','published','Возвращено после проверки')='stale';
end $$;
reset role;
set local role anon;
set local "request.jwt.claim.sub"='';
do $$ begin
 assert public.public_shop_reviews('38000000-0000-4000-8001-000000000001')->>'count'='0';
 assert public.review_media_access('38000000-0000-4000-8005-000000000001') is null;
end $$;
reset role;
rollback;
