begin;
insert into auth.users(id) select ('35000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,2) n;
insert into public.user_roles(user_id,role) select id,'seller' from auth.users where id::text like '35000000-%';
insert into public.user_consents(user_id,consent_type,document_version)
select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '35000000-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
select ('35000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,('35000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 'materials-'||n,id,'Мастер '||n,'verified',now() from public.cities cross join generate_series(1,2) n where name='Волгоград';
set local role authenticated;
set local "request.jwt.claim.sub"='35000000-0000-4000-8000-000000000001';
select public.create_manual_order(gen_random_uuid(),null,'Клиент',null,null,'','phone',current_date+10+n,null,null,'Материалы '||n,null) from generate_series(1,3) n;
reset role;
-- Two equal flour lines, a separate liquid purchase and two boxes per cake.
do $$ declare i public.inquiries; c uuid; v jsonb:='{"packaging":"120","packagingLines":[{"name":"Коробка","pieces":"2"}]}'; begin
 for i in select * from public.inquiries where seller_id='35000000-0000-4000-8001-000000000001' loop
 insert into public.order_calculations(seller_id,inquiry_id,submission_id,work_version,recipe,input,snapshot,note,minimum_kopecks,price_kopecks)
 values(i.seller_id,i.id,gen_random_uuid(),1,'{}',v,jsonb_build_object('recipe','{}'::jsonb,'input',v,'result','{"lines":[{"name":"Мука","grams":30000},{"name":" МУКА ","grams":30000}],"minimum":100,"price":100}'::jsonb),'Заказ',100,100) returning id into c;
 update public.inquiries set calculation_id=c,stage='quoted',price_kopecks=100 where id=i.id;
 end loop;
end $$;
-- Fail after the BEFORE UPDATE trigger has frozen the allocation.
create function pg_temp.materials_test_audit() returns trigger language plpgsql as $$
begin
 if current_setting('test.material_audit',true)='fail' and new.action='order.transition' then
  raise exception 'test unavailable' using errcode='P3500';
 end if;
 return new;
end $$;
create trigger materials_test_audit before insert on public.audit_logs for each row execute function pg_temp.materials_test_audit();
do $$ begin
 assert not has_table_privilege('authenticated','private.production_materials','SELECT');
 assert not has_table_privilege('authenticated','private.production_materials','INSERT');
 assert not has_function_privilege('authenticated','private.material_needs(uuid,uuid)','EXECUTE');
end $$;
set local role authenticated;
do $$ declare a uuid; b uuid; c uuid; k uuid:=gen_random_uuid(); begin
 select id into a from public.inquiries where brief='Материалы 1';
 select id into b from public.inquiries where brief='Материалы 2';
 select id into c from public.inquiries where brief='Материалы 3';
 assert not has_function_privilege('anon','public.order_material_needs(uuid)','execute');
 assert public.record_purchase(k,null,0,current_date-1,'ingredient','мука','',1,'kg',75,10000,false,'')='ok';
 assert public.record_purchase(gen_random_uuid(),null,0,current_date-1,'ingredient','Мука','',1,'l',100,10000,false,'')='ok';
 assert public.record_purchase(gen_random_uuid(),null,0,current_date-1,'packaging','Коробка','',1,'pc',100,2000,false,'')='ok';
 assert (select count(*)=2 from public.order_material_needs(a));
 assert (select need100='60000' and free100='75000' and held100='0' and buy100='0' from public.order_material_needs(a) where kind='ingredient');
 assert (select buy100='100' from public.order_material_needs(a) where kind='packaging');
 assert public.move_order(a,'quoted','confirmed',null,'Согласовано',2)='ok';
 assert public.move_order(a,'quoted','confirmed',null,'Согласовано',2)='stale';
 assert (select held100='60000' and free100='15000' from public.order_material_needs(a) where kind='ingredient');
 assert public.move_order(b,'quoted','confirmed',null,'Согласовано',2)='ok';
 assert (select held100='15000' and free100='0' and buy100='45000' from public.order_material_needs(b) where kind='ingredient');
 assert public.record_purchase(gen_random_uuid(),k,1,current_date-1,'ingredient','мука','',1,'kg',50,10000,false,'Вес по чеку')='ok';
 assert (select held100='50000' from public.order_material_needs(a) where kind='ingredient');
 assert (select held100='0' from public.order_material_needs(b) where kind='ingredient');
 assert public.move_order(a,'confirmed','cancelled',null,'Праздник отменён')='ok';
 assert (select held100='50000' and buy100='10000' from public.order_material_needs(b) where kind='ingredient');
 assert (select held100='100' from public.order_material_needs(b) where kind='packaging');
 perform set_config('test.material_audit','fail',true);
 begin
  perform public.move_order(b,'confirmed','in_production',null,null);
  raise exception 'expected audit failure';
 exception when sqlstate 'P3500' then null;
 end;
 assert (select stage='confirmed' from public.inquiries where id=b);
 assert (select held100='50000' and not frozen_known from public.order_material_needs(b) where kind='ingredient');
 perform set_config('test.material_audit','ok',true);
 assert public.move_order(b,'confirmed','in_production',null,null)='ok';
 assert public.move_order(b,'in_production','cancelled',null,'После замеса')='ok';
 assert public.record_purchase(gen_random_uuid(),null,0,current_date-1,'ingredient','Мука','',1,'g',30000,8000,false,'')='ok';
 assert (select free100='30000' and buy100='30000' from public.order_material_needs(c) where kind='ingredient');
 assert (select held100='50000' from public.order_material_needs(b) where kind='ingredient');
 perform set_config('request.jwt.claim.sub','35000000-0000-4000-8000-000000000002',true);
 assert not exists(select from public.order_material_needs(a));
end $$;
rollback;
