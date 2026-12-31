-- Disposable database only. Every fixture is rolled back.
begin;
insert into auth.users(id) select ('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,4) n;
insert into public.user_roles(user_id,role) values
 ('30000000-0000-4000-8000-000000000001','seller'),('30000000-0000-4000-8000-000000000002','seller'),
 ('30000000-0000-4000-8000-000000000004','admin'),('30000000-0000-4000-8000-000000000004','seller'),
 ('30000000-0000-4000-8000-000000000004','finance'),('30000000-0000-4000-8000-000000000004','support');
insert into public.user_consents(user_id,consent_type,document_version)
select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '30000000-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
select ('30000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 'cost-'||n,id,'Мастер '||n,'verified',now() from public.cities cross join generate_series(1,2) n where name='Волгоград';
set local "request.jwt.claim.sub"='30000000-0000-4000-8000-000000000001';
set local role authenticated;
select public.save_item(null,'Рецепт заказа','Описание изделия длиной более двадцати знаков',100000,24,200,null,gen_random_uuid());
select public.create_manual_order(gen_random_uuid(),null,'Клиент расчёта',null,null,'','phone',current_date+10,null,null,'Заказ с расчётом',null);
reset role;
create temporary table cost_fixture as select
 (select id from public.products where seller_id='30000000-0000-4000-8001-000000000001') as product,
 (select id from public.inquiries where brief='Заказ с расчётом') as inquiry,
 '{"lines":[{"name":"Мука","grams":"200","rubKg":"100","allergens":"","kcal":"","protein":"","fat":"","carbs":""}],"yieldGrams":"200","extra":"0","method":"Секрет метода","composition":"","allergens":"","manual":{"kcal":"","protein":"","fat":"","carbs":""}}'::jsonb as recipe,
 '{"weight":"200","packaging":"100","delivery":"0","other":"0","hours":"1","hourly":"200","base":"1000","discount":"0"}'::jsonb as input;
select public.save_recipe('30000000-0000-4000-8000-000000000001',product,recipe,'Мука','',null,false) from cost_fixture;
-- New storage does not exist before 0033: this suite is first run red.
do $$ declare f record; s jsonb; token uuid:=gen_random_uuid(); c uuid; v integer; before_events integer; begin
 select * into f from cost_fixture;
 s:=jsonb_build_object('title','Рецепт заказа','recipe',f.recipe,'input',f.input,'result',jsonb_build_object('weight',20000,'lines',jsonb_build_array(jsonb_build_object('name','Мука','grams',20000,'rubKg',10000,'cost',2000)),
 'ingredients',2000,'recipeExtra',0,'packaging',10000,'delivery',0,'other',0,'labour',20000,'minimum',32000,'base',100000,'discount',0,'price',100000,'maxDiscount',6800));
 assert not has_table_privilege('authenticated','public.order_calculations','INSERT');
 assert not has_table_privilege('authenticated','public.order_calculations','UPDATE');
 assert not has_table_privilege('authenticated','public.order_calculations','DELETE');
 assert not has_function_privilege('authenticated','public.save_order_calculation(uuid,uuid,uuid,integer,uuid,jsonb,jsonb,jsonb,text,bigint,bigint)','EXECUTE');
 assert not has_function_privilege('anon','public.save_order_calculation(uuid,uuid,uuid,integer,uuid,jsonb,jsonb,jsonb,text,bigint,bigint)','EXECUTE');
 select work_version into v from public.inquiries where id=f.inquiry;
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000002',f.inquiry,f.product,v,token,f.recipe,f.input,s,'Самовывоз',32000,100000)='missing';
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v,token,f.recipe,f.input,s,'Самовывоз',32000,31999)='price';
 assert not exists(select from public.order_calculations);
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v,token,f.recipe||'{"extra":"1"}',f.input,s,'Самовывоз',32000,100000)='recipe_stale';
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v,token,f.recipe,f.input,s,'Самовывоз',32000,100000)='ok';
 select calculation_id into c from public.inquiries where id=f.inquiry;
 assert c is not null;
 assert (select work_version from public.inquiries where id=f.inquiry)=v+1;
 assert (select price_kopecks from public.inquiries where id=f.inquiry)=100000;
 assert (select stage from public.inquiries where id=f.inquiry)='quoted';
 assert (select count(*) from public.order_events where inquiry_id=f.inquiry and calculation_id=c)=1;
 assert exists(select from public.audit_logs where action='order.calculated' and resource='inquiry:'||f.inquiry);
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v,token,f.recipe,f.input,s,'Самовывоз',32000,100000)='ok';
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v,token,f.recipe,f.input,s,'Другие условия',32000,100000)='invalid';
 assert (select count(*) from public.order_calculations)=1;
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v,gen_random_uuid(),f.recipe,f.input,s,'Самовывоз',32000,100000)='stale';
 -- Same price/terms still create a distinct version and historical snapshot.
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v+1,gen_random_uuid(),f.recipe,f.input,s,'Самовывоз',32000,100000)='ok';
 assert (select work_version from public.inquiries where id=f.inquiry)=v+2;
 assert (select count(*) from public.order_calculations)=2;
 assert (select snapshot from public.order_calculations where id=c)=s;
 -- A failed audit rolls back the entire quote, including the snapshot.
end $$;
-- An audit failure must roll back snapshot, quote, event and work version together.
create function pg_temp.reject_cost_audit() returns trigger language plpgsql as $$
begin if new.action='order.calculated' then raise exception 'test audit unavailable'; end if; return new; end $$;
create trigger cost_audit_failure before insert on public.audit_logs for each row execute function pg_temp.reject_cost_audit();
do $$ declare f record; c public.order_calculations; v integer; begin
 select * into f from cost_fixture;
 select * into c from public.order_calculations where inquiry_id=f.inquiry limit 1;
 select work_version into v from public.inquiries where id=f.inquiry;
 begin
  perform public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,v,gen_random_uuid(),f.recipe,f.input,c.snapshot,'Самовывоз',32000,100000);
  raise exception 'audit failure was ignored' using errcode='XX000';
 exception when raise_exception then null; end;
 assert (select count(*) from public.order_calculations)=2;
 assert (select count(*) from public.order_events where inquiry_id=f.inquiry and calculation_id is not null)=2;
 assert (select work_version from public.inquiries where id=f.inquiry)=v;
end $$;
drop trigger cost_audit_failure on public.audit_logs;
-- Quote a native buyer request: only public terms and price enter their projection.
select public.submit_inquiry('cost-1','30000000-0000-4000-8000-000000000003',gen_random_uuid(),'+79990000003',current_date+11,8,null,'Покупательский расчёт');
do $$ declare f record; c public.order_calculations; a uuid; begin
 select * into f from cost_fixture;
 select * into c from public.order_calculations limit 1;
 select id into a from public.inquiries where brief='Покупательский расчёт';
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',a,f.product,1,gen_random_uuid(),f.recipe,f.input,c.snapshot,'Самовывоз',32000,100000)='ok';
 -- Cross-order pointers are denied even to a privileged writer.
 begin
  update public.inquiries set calculation_id=c.id where id=a;
  raise exception 'foreign calculation accepted' using errcode='XX000';
 exception when foreign_key_violation then null; end;
end $$;
grant select on cost_fixture to authenticated;
set local role authenticated;
do $$ declare f record; begin
 select * into f from cost_fixture;
 assert (select count(*) from public.order_calculations)=3;
 assert (select count(*) from public.costing_recipes())=1;
 assert public.move_order(f.inquiry,'quoted','confirmed',null,'Согласовано',1)='stale';
 assert public.move_order(f.inquiry,'quoted','confirmed',null,'Согласовано')='stale';
 assert public.move_order(f.inquiry,'quoted','clarification',null,null)='ok';
 assert public.move_order(f.inquiry,'clarification','quoted',1,'Обход')='calculation_required';
 assert (select stage from public.inquiries where id=f.inquiry)='clarification';
end $$;
reset role;
-- Source changes leave the previously captured full recipe and costs intact.
update public.private_recipes set data=data||'{"extra":"50"}' where product_id=(select product from cost_fixture);
do $$ declare f record; begin
 select * into f from cost_fixture;
 assert (select bool_and(recipe=f.recipe) from public.order_calculations);
 assert public.save_order_calculation('30000000-0000-4000-8000-000000000001',f.inquiry,f.product,
 (select work_version from public.inquiries where id=f.inquiry),gen_random_uuid(),f.recipe,f.input,'{}','Самовывоз',32000,100000)='recipe_stale';
end $$;
set local role authenticated;
set local "request.jwt.claim.sub"='30000000-0000-4000-8000-000000000002';
do $$ begin assert not exists(select from public.order_calculations); assert not exists(select from public.costing_recipes()); end $$;
set local "request.jwt.claim.sub"='30000000-0000-4000-8000-000000000003';
do $$ declare a uuid; begin
 assert not exists(select from public.order_calculations);
 select id into a from public.my_inquiries() where brief='Покупательский расчёт';
 assert a is not null;
 assert (select price_kopecks from public.my_inquiries() where id=a)=100000;
 assert (select jsonb_agg(to_jsonb(e))::text from public.my_inquiry_events(a) e) not like '%Секрет%';
 assert not (select to_jsonb(i) ? 'calculation_id' from public.my_inquiries() i where id=a);
 assert not (select to_jsonb(e) ? 'calculation_id' from public.my_inquiry_events(a) e limit 1);
end $$;
set local "request.jwt.claim.sub"='30000000-0000-4000-8000-000000000004';
do $$ begin assert not exists(select from public.order_calculations); end $$;
reset role;
set local role anon;
do $$ begin assert not has_table_privilege('anon','public.order_calculations','SELECT'); end $$;
reset role;
rollback;
