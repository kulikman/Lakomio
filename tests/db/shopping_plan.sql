begin;
insert into auth.users(id) select ('37000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,2) n;
insert into public.user_roles(user_id,role) select id,'seller' from auth.users where id::text like '37000000-%';
insert into public.user_consents(user_id,consent_type,document_version)
select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '37000000-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
select ('37000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,('37000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 'shopping-'||n,id,'Мастер '||n,'verified',now() from public.cities cross join generate_series(1,2) n where name='Волгоград';
set local role authenticated;
set local "request.jwt.claim.sub"='37000000-0000-4000-8000-000000000001';
select public.create_manual_order(gen_random_uuid(),null,'Клиент',null,null,'','phone',current_date+10+n,null,null,'Материалы '||n,null) from generate_series(1,4) n;
reset role;
-- The two flour lines use different casing and must resolve to one material.
do $$ declare i public.inquiries; c uuid; v jsonb:='{"packaging":"120","packagingLines":[{"name":"Коробка","pieces":"2"}]}'; begin
 for i in select * from public.inquiries where seller_id='37000000-0000-4000-8001-000000000001' loop
 insert into public.order_calculations(seller_id,inquiry_id,submission_id,work_version,recipe,input,snapshot,note,minimum_kopecks,price_kopecks)
 values(i.seller_id,i.id,gen_random_uuid(),1,'{}',v,jsonb_build_object('recipe','{}'::jsonb,'input',v,'result','{"lines":[{"name":"Мука","grams":30000},{"name":" МУКА ","grams":30000}],"minimum":100,"price":100}'::jsonb),'Заказ',100,100) returning id into c;
 update public.inquiries set calculation_id=c,stage='quoted',price_kopecks=100 where id=i.id;
 end loop;
end $$;
-- Older priced snapshots recorded a packaging cost before piece counts existed.
update public.order_calculations set input=input-'packagingLines', snapshot=jsonb_set(snapshot #- '{input,packagingLines}','{result,packaging}','120')
 where inquiry_id=(select id from public.inquiries where brief='Материалы 4');
set local role authenticated;
do $$ declare a uuid; b uuid; c uuid; plan jsonb; flour jsonb; boxes jsonb;
 receipt uuid:=gen_random_uuid(); correction uuid:=gen_random_uuid(); unpriced uuid; begin
 select id into a from public.inquiries where brief='Материалы 1';
 select id into b from public.inquiries where brief='Материалы 2';
 select id into c from public.inquiries where brief='Материалы 3';
 assert public.record_purchase(receipt,null,0,current_date,'ingredient','Мука','',2,'g',50000,24000,false,'')='ok';
 assert public.record_purchase(correction,null,0,current_date,'ingredient','Мука','',1,'kg',200,10000,false,'')='ok';
 assert public.record_purchase(gen_random_uuid(),correction,1,current_date,'ingredient','Мука','',1,'ml',50000,5000,false,'Исправлена единица')='ok';
 assert public.count_material(gen_random_uuid(),'ingredient','Мука','g','100000','20000','Взвешено')='ok';
 -- C is outside the chosen dates, but the next delivery will first top up its 600 g reserve.
 assert public.move_order(c,'quoted','confirmed',null,'Согласовано',2)='ok';
 assert public.move_order(a,'quoted','confirmed',null,'Согласовано',2)='ok';
 assert public.move_order(b,'quoted','confirmed',null,'Согласовано',2)='ok';
 plan:=public.shopping_plan(current_date+11,current_date+12);
 assert jsonb_array_length(plan->'orders')=2;
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 select m into boxes from jsonb_array_elements(plan->'materials') m where m->>'kind'='packaging';
 assert flour->>'stock100'='20000' and flour#>>'{pack,receipt_id}'=receipt::text;
 assert flour#>>'{days,0,held100}'='0' and flour#>>'{days,0,short100}'='100000' and flour#>>'{days,1,short100}'='160000';
 assert boxes->'stock100'='null' and boxes->'pack'='null';
 assert flour#>>'{days,0,other100}'='60000' and flour#>>'{days,1,other100}'='60000';
 assert public.count_material(gen_random_uuid(),'packaging','Коробка','pc',null,'10000','Пересчитаны коробки')='ok';
 plan:=public.shopping_plan(current_date+11,current_date+12);
 assert plan#>>'{materials,0,kind}'='ingredient' and plan#>>'{materials,1,kind}'='packaging';
 perform public.set_day_limit(current_date+11,3);
 assert public.reschedule_order(b,gen_random_uuid(),(select work_version from public.inquiries where id=b),
        current_date+11,'Одна дата выдачи',true)='ok';
 plan:=public.shopping_plan(current_date+11,current_date+11);
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert jsonb_array_length(flour->'days')=1 and jsonb_array_length(flour#>'{days,0,orders}')=2;
 assert flour#>>'{days,0,need100}'='120000' and flour#>>'{days,0,short100}'='160000';
 assert public.reschedule_order(b,gen_random_uuid(),(select work_version from public.inquiries where id=b),
        current_date+12,'Вернули дату выдачи',true)='ok';
 assert public.record_purchase(gen_random_uuid(),null,0,current_date,'ingredient','Мука','',1,'g',50000,12000,false,'')='ok';
 plan:=public.shopping_plan(current_date+11,current_date+12);
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert flour#>>'{days,0,held100}'='10000' and flour#>>'{days,0,short100}'='50000' and flour#>>'{days,1,short100}'='110000';
 assert public.move_order(c,'confirmed','cancelled',null,'Отмена')='ok';
 assert public.move_order(a,'confirmed','in_production',null,null)='ok';
 plan:=public.shopping_plan(current_date+11,current_date+12);
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert flour#>>'{days,0,short100}'='0' and flour#>>'{days,1,short100}'='50000';
 assert public.count_material(gen_random_uuid(),'ingredient','Мука','g','70000','40000','Пересчитано')='ok';
 plan:=public.shopping_plan(current_date+11,current_date+12);
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert flour#>>'{days,0,short100}'='20000' and flour#>>'{days,1,short100}'='80000';
 assert public.use_order_materials(gen_random_uuid(),a,'[{"kind":"ingredient","name":"Мука","used100":"35000","loss100":"0"},{"kind":"packaging","name":"Коробка","used100":"0","loss100":"0"}]')='ok';
 plan:=public.shopping_plan(current_date+11,current_date+12);
 assert jsonb_array_length(plan->'orders')=1 and plan#>>'{orders,0,id}'=b::text;
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert flour#>>'{days,0,short100}'='55000';
 -- Orders without a snapshot must stay visible with an incomplete budget.
 unpriced:=public.create_manual_order(gen_random_uuid(),null,'Ещё клиент',null,null,'','phone',current_date+16,null,null,'Без рецепта',10000);
 assert public.move_order(unpriced,'quoted','confirmed',null,'Согласовано')='ok';
 plan:=public.shopping_plan(current_date+16,current_date+16);
 assert plan#>>'{orders,0,id}'=unpriced::text and plan#>'{orders,0,missing}'='true' and plan->'materials'='[]'::jsonb;
 -- A reschedule changes the buying deadline without altering any receipts.
 assert public.reschedule_order(b,gen_random_uuid(),(select work_version from public.inquiries where id=b),
        current_date+17,'По согласованию',true)='ok';
 assert public.shopping_plan(current_date+12,current_date+12)='{"orders":[],"materials":[]}'::jsonb;
 plan:=public.shopping_plan(current_date+17,current_date+17);
 assert plan#>>'{orders,0,id}'=b::text;
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert flour->>'stock100'='5000' and flour#>>'{days,0,short100}'='55000';
 assert public.move_order((select id from public.inquiries where brief='Материалы 4'),'quoted','confirmed',null,'Согласовано',2)='ok';
 plan:=public.shopping_plan(current_date+14,current_date+14);
 assert plan#>'{orders,0,packaging_unknown}'='true' and plan#>'{orders,0,missing}'='false';
 -- Extra material for an already-started order comes from free stock after live confirmations.
 assert public.move_order(b,'confirmed','in_production',null,null)='ok';
 plan:=public.shopping_plan(current_date+17,current_date+17);
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert flour#>>'{days,0,held100}'='5000' and flour#>>'{days,0,short100}'='115000';
 assert public.move_order((select id from public.inquiries where brief='Материалы 4'),'confirmed','cancelled',null,'Отмена до работы')='ok';
 plan:=public.shopping_plan(current_date+17,current_date+17);
 select m into flour from jsonb_array_elements(plan->'materials') m where m->>'kind'='ingredient';
 assert flour#>>'{days,0,held100}'='5000' and flour#>>'{days,0,short100}'='55000';
 assert public.shopping_plan(current_date+20,current_date+19)='{"orders":[],"materials":[]}'::jsonb;
 assert has_function_privilege('authenticated','public.shopping_plan(date,date)','execute');
 assert not has_function_privilege('anon','public.shopping_plan(date,date)','execute');
 perform set_config('request.jwt.claim.sub','37000000-0000-4000-8000-000000000002',true);
 assert public.shopping_plan(current_date,current_date+20)='{"orders":[],"materials":[]}'::jsonb;
end $$;
reset role;
rollback;
