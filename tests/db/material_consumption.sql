begin;
insert into auth.users(id) select ('36000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,2) n;
insert into public.user_roles(user_id,role) select id,'seller' from auth.users where id::text like '36000000-%';
insert into public.user_consents(user_id,consent_type,document_version)
select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '36000000-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
select ('36000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,('36000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 'consumption-'||n,id,'Мастер '||n,'verified',now() from public.cities cross join generate_series(1,2) n where name='Волгоград';
set local role authenticated;
set local "request.jwt.claim.sub"='36000000-0000-4000-8000-000000000001';
select public.create_manual_order(gen_random_uuid(),null,'Клиент',null,null,'','phone',current_date+10+n,null,null,'Материалы '||n,null) from generate_series(1,3) n;
reset role;
-- Two equal flour lines, a separate liquid purchase and two boxes per cake.
do $$ declare i public.inquiries; c uuid; v jsonb:='{"packaging":"120","packagingLines":[{"name":"Коробка","pieces":"2"}]}'; begin
 for i in select * from public.inquiries where seller_id='36000000-0000-4000-8001-000000000001' loop
 insert into public.order_calculations(seller_id,inquiry_id,submission_id,work_version,recipe,input,snapshot,note,minimum_kopecks,price_kopecks)
 values(i.seller_id,i.id,gen_random_uuid(),1,'{}',v,jsonb_build_object('recipe','{}'::jsonb,'input',v,'result','{"lines":[{"name":"Мука","grams":30000},{"name":" МУКА ","grams":30000}],"minimum":100,"price":100}'::jsonb),'Заказ',100,100) returning id into c;
 update public.inquiries set calculation_id=c,stage='quoted',price_kopecks=100 where id=i.id;
 end loop;
end $$;
create function pg_temp.abort_stock_audit() returns trigger language plpgsql as $$
begin
 if new.action='stock.used' and current_setting('test.fail_stock_audit',true)='yes' then raise exception 'test stock audit failure'; end if;
 return new;
end $$;
create trigger abort_stock_audit before insert on public.audit_logs for each row execute function pg_temp.abort_stock_audit();
set local role authenticated;
do $$ declare
 a uuid; b uuid; token uuid:=gen_random_uuid(); sale uuid:=gen_random_uuid(); receipt uuid:=gen_random_uuid();
 basket jsonb:='[{"kind":"ingredient","name":"Мука","used100":"52000","loss100":"1000"},{"kind":"packaging","name":"Коробка","used100":"1","loss100":"0"}]';
begin
 select id into a from public.inquiries where brief='Материалы 1';
 select id into b from public.inquiries where brief='Материалы 2';
 assert public.record_purchase(receipt,null,0,current_date-1,'ingredient','Мука','',1,'kg',100,10000,false,'')='ok';
 assert public.count_material(token,'ingredient','Мука','g','100000','95000','Взвешено')='ok';
 assert public.count_material(token,'ingredient','Мука','g','100000','95000','Взвешено')='ok';
 assert public.count_material(gen_random_uuid(),'ingredient','Мука','g','100000','90000','Другое устройство')='stale';
 assert public.count_material(gen_random_uuid(),'packaging','Коробка','pc',null,'250','Пересчитаны')='invalid';
 assert public.count_material(gen_random_uuid(),'packaging','Коробка','pc',null,'500','Пересчитаны')='ok';
 assert public.record_purchase(gen_random_uuid(),receipt,1,current_date-1,'ingredient','Мука','',1,'g',80000,10000,false,'Исправлен старый чек')='ok';
 assert (select quantity100='95000' from public.purchase_stock() where kind='ingredient');
 assert (select unit_kopecks is null and quantity100='500' from public.purchase_stock() where kind='packaging');
 assert public.move_order(a,'quoted','confirmed',null,'Согласовано',2)='ok';
 assert public.move_order(b,'quoted','confirmed',null,'Согласовано',2)='ok';
 assert public.use_order_materials(sale,a,jsonb_set(basket,'{1,used100}','"100"'))='status';
 assert public.move_order(a,'confirmed','in_production',null,null)='ok';
 assert public.use_order_materials(sale,a,basket)='invalid';
 basket:=jsonb_set(basket,'{1,used100}','"100"');
 assert public.use_order_materials(sale,a,basket-1)='invalid';
 assert public.use_order_materials(sale,a,jsonb_set(basket,'{0,used100}','"80000"'))='shortage';
 perform set_config('test.fail_stock_audit','yes',true);
 begin
  perform public.use_order_materials(sale,a,basket);
  raise exception 'Expected audit failure';
 exception when raise_exception then assert sqlerrm='test stock audit failure'; end;
 perform set_config('test.fail_stock_audit','no',true);
 assert not exists(select from public.material_movements where inquiry_id=a);
 assert (select quantity100='95000' from public.purchase_stock() where kind='ingredient');
 assert public.use_order_materials(sale,a,basket)='ok';
 assert public.use_order_materials(sale,a,basket)='ok';
 assert public.use_order_materials(gen_random_uuid(),a,basket)='posted';
 assert (select count(*)=2 from public.material_movements where inquiry_id=a);
 assert (select quantity100='42000' and name='Мука' from public.purchase_stock() where kind='ingredient');
 assert (select held100='42000' from public.order_material_needs(b) where kind='ingredient');
 assert (select quantity100='400' from public.purchase_stock() where kind='packaging');
 assert public.move_order(a,'in_production','ready',null,null)='ok';
 assert public.move_order(a,'ready','completed',null,null)='ok';
 assert (select quantity100='42000' and name='Мука' from public.purchase_stock() where kind='ingredient');
 assert public.count_material(gen_random_uuid(),'ingredient','Мука','g','42000','0','Полка пуста')='ok';
 assert (select held100='0' from public.order_material_needs(b) where kind='ingredient');
 assert public.count_material(gen_random_uuid(),'ingredient','Мука','g','0','0','Сверка')='ok';
 assert public.record_purchase(gen_random_uuid(),null,0,current_date,'ingredient','Мука','',1,'g',5000,3500,false,'')='ok';
 assert (select quantity100='5000' from public.purchase_stock() where kind='ingredient');
 assert public.count_material(token,'ingredient','Мука','g','100000','95001','Взвешено')='invalid';
 -- A late cancellation can be reconciled even when nothing had been posted yet.
 assert public.move_order(b,'confirmed','in_production',null,null)='ok';
 assert public.move_order(b,'in_production','cancelled',null,'Клиент отменил во время работы')='ok';
 assert (select held100='5000' from public.order_material_needs(b) where kind='ingredient');
 assert public.use_order_materials(gen_random_uuid(),b,
   '[{"kind":"ingredient","name":"Мука","used100":"4500","loss100":"500"},{"kind":"packaging","name":"Коробка","used100":"0","loss100":"0"}]')='ok';
 assert (select quantity100='0' from public.purchase_stock() where kind='ingredient');
 assert (select quantity100='400' from public.purchase_stock() where kind='packaging');
 assert not has_table_privilege('authenticated','public.material_movements','UPDATE') and not has_table_privilege('authenticated','public.material_movements','INSERT');
 assert not has_table_privilege('anon','public.material_movements','SELECT');
 perform set_config('request.jwt.claim.sub','36000000-0000-4000-8000-000000000002',true);
 assert not exists(select from public.material_movements);
 assert public.use_order_materials(sale,a,basket)='missing';
end $$;
reset role;
rollback;
