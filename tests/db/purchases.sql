-- Synthetic workshops and actors in a transaction rolled back by the test.
begin;
insert into auth.users(id) select ('34000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,3) n;
insert into public.user_roles(user_id,role) select id,'seller' from auth.users where id::text like '34000000-%' and id::text not like '%3';
insert into public.user_consents(user_id,consent_type,document_version)
select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '34000000-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
select ('34000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,('34000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 'stock-'||n,id,'Мастер '||n,'verified',now() from public.cities cross join generate_series(1,2) n where name='Волгоград';
set local role authenticated;
set local "request.jwt.claim.sub"='34000000-0000-4000-8000-000000000001';
do $$ declare a uuid:='34000000-0000-4000-81aa-000000000001'; token uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); d date:=current_date-1; begin
 assert not has_table_privilege('authenticated','public.purchase_revisions','INSERT');
 assert not has_table_privilege('authenticated','public.purchase_revisions','UPDATE');
 assert not has_table_privilege('authenticated','public.purchase_revisions','DELETE');
 assert not has_function_privilege('anon','public.purchase_stock()','EXECUTE');
 assert public.record_purchase(a,null,0,d,'ingredient',' Масло  ','Магазин',2,'g',18000,44000,false,'')='ok';
 assert public.record_purchase(a,null,0,d,'ingredient','Масло','Магазин',2,'g',18000,44000,false,'')='ok';
 assert public.record_purchase(a,null,0,d,'ingredient','Масло','Магазин',2,'g',18000,44001,false,'')='invalid';
 assert (select count(*) from public.purchase_receipts())=1;
 assert (select quantity100='36000' and unit_kopecks=122222 from public.purchase_stock());
 assert public.record_purchase(b,null,0,d,'ingredient','масло','',1,'kg',50,30000,false,'')='ok';
 assert (select count(*) from public.purchase_stock())=1;
 assert (select quantity100='86000' and unit_kopecks=86047 from public.purchase_stock());
 assert public.record_purchase(token,a,1,d,'packaging','Коробки','Опт',1,'pc',5000,125000,false,'Исправлена позиция')='ok';
 assert public.record_purchase(gen_random_uuid(),a,1,d,'ingredient','Масло','',1,'g',100,500,false,'Старая форма')='stale';
 assert public.record_purchase(gen_random_uuid(),a,2,d,'packaging','Коробки','Опт',1,'pc',4000,125000,false,'Пересчитаны штуки')='ok';
 assert public.record_purchase(token,a,1,d,'packaging','Коробки','Опт',1,'pc',5000,125000,false,'Исправлена позиция')='ok';
 assert (select quantity100='4000' and unit_kopecks=3125 from public.purchase_stock() where kind='packaging');
 assert (select quantity100='50000' and unit_kopecks=60000 from public.purchase_stock() where kind='ingredient');
 assert (select count(*) from public.purchase_revisions where receipt_id=a)=3;
 assert (select version from public.purchase_receipts() where receipt_id=a)=3;
 assert public.record_purchase(gen_random_uuid(),a,3,d,'packaging','Коробки','',1,'pc',50,100,false,'Проверка')='invalid';
 assert public.record_purchase(gen_random_uuid(),a,3,d,'packaging','Коробки','',1,'pc',100,100,false,'')='invalid';
 assert public.record_purchase(gen_random_uuid(),null,0,d,'ingredient','Пробник','',1,'ml',100,0,false,'')='invalid';
 assert public.record_purchase(gen_random_uuid(),null,0,d,'ingredient','Пробник','',1,'ml',100,0,true,'')='ok';
 assert public.record_purchase(gen_random_uuid(),null,0,current_date+3,'ingredient','Будущая поставка','',1,'kg',100,2000,false,'')='invalid';
 assert (select count(*) from public.audit_logs where action='purchase.corrected')=2;
end $$;
set local "request.jwt.claim.sub"='34000000-0000-4000-8000-000000000002';
do $$ begin
 assert not exists(select from public.purchase_stock());
 assert not exists(select from public.purchase_receipts());
 assert not exists(select from public.purchase_revisions);
 assert public.record_purchase(gen_random_uuid(),'34000000-0000-4000-81aa-000000000001',3,current_date-1,'packaging','Коробки','',1,'pc',100,100,false,'Чужая запись')='missing';
end $$;
set local "request.jwt.claim.sub"='34000000-0000-4000-8000-000000000003';
do $$ begin
 assert not exists(select from public.purchase_stock());
 assert public.record_purchase(gen_random_uuid(),null,0,current_date-1,'packaging','Коробки','',1,'pc',100,100,false,'')='missing';
end $$;
reset role;
-- If the audit cannot be recorded, the stock and the revision number must stay unchanged.
create function pg_temp.purchase_audit_error() returns trigger language plpgsql as $$
begin
 if new.action='purchase.corrected' then raise exception 'test unavailable' using errcode='P3400'; end if;
 return new;
end $$;
create trigger purchase_test_audit before insert on public.audit_logs for each row execute function pg_temp.purchase_audit_error();
set local role authenticated;
set local "request.jwt.claim.sub"='34000000-0000-4000-8000-000000000001';
do $$ declare a uuid:='34000000-0000-4000-81aa-000000000001'; begin
 begin
  perform public.record_purchase(gen_random_uuid(),a,3,current_date-1,'packaging','Коробки','Опт',1,'pc',1000,125000,false,'Проверка отката');
  raise exception 'expected audit failure';
 exception when sqlstate 'P3400' then null;
 end;
 assert (select version from public.purchase_receipts() where receipt_id=a)=3;
 assert (select quantity100='4000' from public.purchase_stock() where kind='packaging');
end $$;
reset role;
update public.sellers set status='suspended' where slug='stock-1';
set local role authenticated;
do $$ begin
 assert not exists(select from public.purchase_revisions);
 assert not exists(select from public.purchase_receipts());
 assert not exists(select from public.purchase_stock());
end $$;
reset role;
rollback;
