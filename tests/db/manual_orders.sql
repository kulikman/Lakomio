-- Run after sellers.sql in the disposable lakomio_test database.
begin;
insert into auth.users(id) select ('20000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,4) n;
insert into public.user_roles(user_id,role) values
 ('20000000-0000-4000-8000-000000000001','seller'),
 ('20000000-0000-4000-8000-000000000002','seller'),
 ('20000000-0000-4000-8000-000000000004','admin'),
 ('20000000-0000-4000-8000-000000000004','support'),
 ('20000000-0000-4000-8000-000000000004','finance'),
 ('20000000-0000-4000-8000-000000000004','moderator');
insert into public.user_consents(user_id,consent_type,document_version)
select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t
where id::text like '20000000-%';
insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
select ('20000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,
 ('20000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 'manual-'||n,id,'Мастер '||n,'verified',now()
from public.cities cross join generate_series(1,2) n where name='Волгоград';
set local role authenticated;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000001';
do $$ declare c uuid; a uuid; b uuid; before_count integer; d date:=current_date+3; begin
 c:=public.save_external_customer(null,'30000000-0000-4000-8000-000000000001','Мария',null,'@maria','Любит медовик');
 assert c is not null;
 assert public.save_external_customer(null,'30000000-0000-4000-8000-000000000001','Мария',null,'@maria','Любит медовик')=c;
 assert public.save_external_customer(null,'30000000-0000-4000-8000-000000000001','Другая',null,'@maria','Любит медовик') is null;
 assert public.save_external_customer(c,null,'Мария новая',null,'@maria','Любит медовик',1)=c;
 assert public.save_external_customer(c,null,'Мария новая',null,'@maria','Любит медовик',1)=c;
 assert public.save_external_customer(c,null,'Устаревшая правка',null,'@maria','Любит медовик',1) is null;
 assert (select version from public.external_customers where id=c)=2;
 assert public.save_external_customer(null,gen_random_uuid(),'   ',null,null,'') is null;
 assert public.save_external_customer(null,gen_random_uuid(),chr(160),null,null,'') is null;
 assert public.save_external_customer(null,gen_random_uuid(),'Мария','bad',null,'') is null;
 assert public.save_external_customer(null,gen_random_uuid(),'Тёзка',null,'@maria','')<>c;
 assert (select count(*) from public.my_customers() where customer_kind='external')=2;
 assert not has_table_privilege('authenticated','public.external_customers','INSERT');
 assert not has_function_privilege('authenticated','public.workshop_id(uuid)','EXECUTE');
 a:=public.create_manual_order('30000000-0000-4000-8000-000000000002',c,'',null,null,'','telegram',d,'15:30',null,'Медовик 2 кг',480050);
 assert a is not null;
 assert public.create_manual_order('30000000-0000-4000-8000-000000000002',c,'',null,null,'','telegram',d,'15:30',null,'Медовик 2 кг',480050)=a;
 assert public.create_manual_order('30000000-0000-4000-8000-000000000002',c,'',null,null,'','telegram',d,'15:30',null,'Медовик 2 кг',480051) is null;
 assert (select stage from public.inquiries where id=a)='quoted';
 assert (select price_kopecks from public.inquiries where id=a)=480050;
 assert (select event_time from public.inquiries where id=a)='15:30'::time;
 assert (select customer_id from public.inquiries where id=a) is null;
 assert (select count(*) from public.order_events where inquiry_id=a)=1;
 assert (select used from public.workshop_month(d) where day=d)=0;
 assert public.create_manual_order(gen_random_uuid(),c,'',null,null,'','lakomio',d,null,null,'Медовик',null) is null;
 assert public.create_manual_order(gen_random_uuid(),c,'',null,null,'','phone',d,'24:00',null,'Медовик',null) is null;
 assert public.create_manual_order(gen_random_uuid(),c,'',null,null,'','phone',d-10,null,null,'Медовик',null) is null;
 assert public.create_manual_order(gen_random_uuid(),c,'',null,null,'','phone',d,null,0,'Медовик',null) is null;
 assert public.create_manual_order(gen_random_uuid(),c,'',null,null,'','phone',d,null,null,'Медовик',0) is null;
 assert public.set_day_limit(d,1)='ok';
 assert public.move_order(a,'quoted','confirmed',null,null)='agreement';
 assert public.move_order(a,'quoted','confirmed',null,'Согласовано')='ok';
 assert public.create_manual_order('30000000-0000-4000-8000-000000000002',c,'',null,null,'','telegram',d,'15:30',null,'Медовик 2 кг',480050)=a;
 b:=public.create_manual_order('30000000-0000-4000-8000-000000000003',null,'Ольга','+79990000001',null,'','in_person',d,null,null,'Торт 1 кг',null);
 assert b is not null, 'unconfirmed manual intake is allowed on a full date';
 assert (select stage from public.inquiries where id=b)='request_submitted';
 assert public.move_order(b,'request_submitted','quoted',250000,'Самовывоз')='ok';
 assert public.move_order(b,'quoted','confirmed',null,'Согласовано')='full';
 select count(*) into before_count from public.order_events;
 assert public.move_order(a,'confirmed','cancelled',null,' ')='note';
 assert (select count(*) from public.order_events)=before_count;
 assert public.move_order(a,'confirmed','cancelled',null,'Клиент передумал')='ok';
 assert public.move_order(a,'confirmed','cancelled',null,'Повтор')='stale';
 assert (select used from public.workshop_month(d) where day=d)=0;
 assert public.move_order(b,'quoted','confirmed',null,'Согласовано')='ok';
 assert public.move_order(b,'confirmed','in_production',null,null)='ok';
 assert public.move_order(b,'in_production','ready',null,null)='ok';
 assert public.move_order(b,'ready','completed',null,null)='ok';
 assert (select used from public.workshop_month(d) where day=d)=1;
 assert public.set_day_limit(d,0)='busy';
 assert public.move_order(b,'completed','cancelled',null,'Повтор')='invalid';
 assert (select count(*) from public.my_customers() where customer_kind='external')=3;
end $$;
reset role;
do $$ begin
 assert (select count(*) from auth.users where id::text like '20000000-%')=4, 'no fabricated buyer accounts';
 assert not exists(select from public.notifications where user_id::text like '20000000-%'), 'manual entry does not notify a buyer or its author';
end $$;
-- Failed audit must roll back the client, order and initial quote together.
alter table public.audit_logs add constraint manual_fail_audit check(action<>'order.manual_created') not valid;
set local role authenticated;
do $$ begin
 begin
  perform public.create_manual_order('30000000-0000-4000-8000-000000000004',null,'Откат',null,null,'','phone',current_date+3,null,null,'Тест отката',10000);
  raise exception 'expected audit failure';
 exception when check_violation then null;
 end;
 assert not exists(select from public.inquiries where submission_id='30000000-0000-4000-8000-000000000004');
 assert not exists(select from public.external_customers where submission_id='30000000-0000-4000-8000-000000000004');
end $$;
reset role;
alter table public.audit_logs drop constraint manual_fail_audit;
-- Another workshop cannot read or link the contact, or change the order.
set local role authenticated;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000002';
do $$ begin
 assert not exists(select from public.my_customers());
 assert not exists(select from public.external_customers);
 assert not exists(select from public.inquiries);
 assert public.save_external_customer((select external_customer_id from public.inquiries limit 1),null,'Чужой',null,null,'') is null;
end $$;
reset role;
-- Read an ID as the test owner; passing it still grants no permission.
select set_config('test.manual_id',(select id::text from public.inquiries where source='in_person'),true);
select set_config('test.contact_id',(select external_customer_id::text from public.inquiries where source='in_person'),true);
set local role authenticated;
do $$ begin
 assert public.move_order(current_setting('test.manual_id')::uuid,'cancelled','ready',null,null)='missing';
 assert public.save_external_customer(current_setting('test.contact_id')::uuid,null,'Чужой',null,null,'') is null;
 assert public.create_manual_order(gen_random_uuid(),current_setting('test.contact_id')::uuid,'',null,null,'','phone',current_date+3,null,null,'Чужой заказ',10000) is null;
end $$;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000003';
do $$ begin
 assert not exists(select from public.my_inquiries());
 assert not exists(select from public.my_inquiry_events(current_setting('test.manual_id')::uuid));
 assert not exists(select from public.inquiries);
 assert not exists(select from public.external_customers);
end $$;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000004';
do $$ begin
 assert not exists(select from public.admin_inquiry(current_setting('test.manual_id')::uuid));
 assert public.admin_reveal_inquiry_phone(current_setting('test.manual_id')::uuid,'Проверка CRM') is null;
 begin
  perform public.admin_reveal_inquiry_phone(current_setting('test.manual_id')::uuid,chr(160));
  raise exception 'expected blank reason rejection';
 exception when invalid_parameter_value then null;
 end;
 assert not exists(select from public.external_customers);
 assert not exists(select from public.my_customers());
end $$;
reset role;
delete from public.user_consents where user_id='20000000-0000-4000-8000-000000000001' and consent_type='terms';
set local role authenticated;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000001';
do $$ begin
 assert not exists(select from public.my_customers());
 assert not exists(select from public.external_customers);
 assert not exists(select from public.inquiries where customer_id is null);
 assert not exists(select from public.order_events);
 assert public.create_manual_order(gen_random_uuid(),null,'Закрыто',null,null,'','phone',current_date+3,null,null,'Нет согласий',10000) is null;
end $$;
reset role;
set local role anon;
do $$ begin
 assert not has_table_privilege('anon','public.external_customers','SELECT');
 assert not has_function_privilege('anon','public.create_manual_order(uuid,uuid,text,text,text,text,text,date,text,integer,text,bigint)','EXECUTE');
end $$;
reset role;
rollback;
