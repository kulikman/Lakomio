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
do $$ declare d date:=date_trunc('week',current_date+21)::date; a uuid; b uuid; c uuid; v integer; e integer; begin
 assert public.save_workshop_calendar(array[1,2,3,4,5,6,7],2,2,0,0)='ok';
 for n in 0..3 loop
  b:=public.create_manual_order(gen_random_uuid(),null,'Для переноса '||n,null,null,'','phone',d+(n/2)*7+(n%2),'15:30',8,'Торт '||n,100000);
  assert public.move_order(b,'quoted','confirmed',null,'Согласовано')='ok';
  if n=0 then a:=b; end if;
 end loop;
 assert public.save_workshop_calendar(array[1,2,3,4,5,6,7],2,2,365,1)='ok';
 select work_version into v from public.inquiries where id=a;
 assert public.reschedule_day(a,d+2)='open', 'own slot excluded from full week';
 assert public.reschedule_order(a,'72000000-0000-4000-8000-000000000001',v,d+2,'Клиент перенёс праздник',true)='ok';
 assert (select event_date from public.inquiries where id=a)=d+2;
 assert (select event_time from public.inquiries where id=a)='15:30'::time;
 assert (select price_kopecks from public.inquiries where id=a)=100000;
 assert (select stage from public.inquiries where id=a)='confirmed';
 assert (select used from public.workshop_month(d) where day=d)=0;
 assert (select used from public.workshop_month(d) where day=d+2)=1;
 assert (select week_used from public.workshop_month(d) where day=d+2)=2;
 assert public.reschedule_order(a,'72000000-0000-4000-8000-000000000001',v,d+2,'Клиент перенёс праздник',true)='ok';
 assert public.reschedule_order(a,'72000000-0000-4000-8000-000000000001',v,d+3,'Клиент перенёс праздник',true)='invalid';
 assert (select count(*) from public.order_events where inquiry_id=a and kind='reschedule')=1;
 assert public.reschedule_order(a,gen_random_uuid(),v,d+3,'Устаревшая форма',true)='stale';
 select work_version into v from public.inquiries where id=a;
 assert public.reschedule_order(a,gen_random_uuid(),v,d+9,'Другая полная неделя',true)='week_full';
 assert public.set_day_limit(d+1,1)='ok';
 assert public.reschedule_order(a,gen_random_uuid(),v,d+1,'Другой полный день',true)='full';
 assert public.reschedule_order(a,gen_random_uuid(),v,current_date-1,'Прошедшая дата',true)='past';
 assert public.reschedule_order(a,gen_random_uuid(),v,d+3,'Не согласовано',false)='agreement';
 assert public.reschedule_order(a,gen_random_uuid(),v,d+3,U&'\00A0',true)='note';
 assert public.reschedule_order(a,gen_random_uuid(),v,d+2,'Та же дата',true)='same_date';
 assert public.add_workshop_vacation(gen_random_uuid(),d+14,d+15)='ok';
 assert public.reschedule_order(a,gen_random_uuid(),v,d+14,'Дата в отпуске',true)='closed';
 assert (select work_version from public.inquiries where id=a)=v, 'failed moves leave version untouched';
 assert public.reschedule_order(a,'72000000-0000-4000-8000-000000000002',v,d+3,'Другой день',true)='ok';
 assert public.reschedule_order(a,'72000000-0000-4000-8000-000000000001',v-1,d+2,'Клиент перенёс праздник',true)='ok', 'retry old success never moves it back';
 assert (select event_date from public.inquiries where id=a)=d+3;
 select id into b from public.inquiries where event_date=d+7;
 assert public.move_order(b,'confirmed','cancelled',null,'Освобождаем место')='ok';
 select work_version into v from public.inquiries where id=a;
 assert public.reschedule_order(a,gen_random_uuid(),v,d+7,'Новая неделя',true)='ok';
 assert (select week_used from public.workshop_month(d) where day=d)=1;
 assert (select week_used from public.workshop_month(d+7) where day=d+7)=2;
 assert public.move_order(a,'confirmed','in_production',null,null)='ok';
 select work_version into v from public.inquiries where id=a;
 assert public.reschedule_order(a,gen_random_uuid(),v,d+9,'Уже в работе',true)='ok';
 assert (select stage from public.inquiries where id=a)='in_production';
 assert public.move_order(a,'in_production','ready',null,null)='ok';
 select work_version into v from public.inquiries where id=a;
 assert public.reschedule_order(a,gen_random_uuid(),v,d+5,'Готов к новой выдаче',true)='ok';
 assert public.move_order(a,'ready','completed',null,null)='ok';
 select work_version into v from public.inquiries where id=a;
 assert public.reschedule_order(a,gen_random_uuid(),v,d+6,'Уже выдан',true)='status';
 assert (select count(*) from public.order_events where inquiry_id=a and kind='reschedule')=5;
end $$;
reset role;
-- Native buyer history contains dates, not the seller's internal reason.
select public.submit_inquiry('manual-1','20000000-0000-4000-8000-000000000003','72000000-0000-4000-8000-000000000010','+79990000003',current_date+500,8,null,'Публичный перенос');
set local role authenticated;
do $$ declare a uuid; v integer; notifications_before integer; begin
 select id into a from public.inquiries where brief='Публичный перенос';
 assert public.move_order(a,'request_submitted','quoted',200000,'Самовывоз')='ok';
 assert public.move_order(a,'quoted','confirmed',null,'Согласовано')='ok';
 select work_version into v from public.inquiries where id=a;
 assert v=3;
 select count(*) into notifications_before from public.notifications where user_id='20000000-0000-4000-8000-000000000003';
 assert public.reschedule_order(a,'72000000-0000-4000-8000-000000000011',v,current_date+501,'Внутренняя причина мастера',true)='ok';
 assert (select count(*) from public.notifications where user_id='20000000-0000-4000-8000-000000000003')=notifications_before, 'no false confirmation notification';
end $$;
reset role;
do $$ begin
 assert public.submit_inquiry('manual-1','20000000-0000-4000-8000-000000000003','72000000-0000-4000-8000-000000000010','+79990000003',current_date+500,8,null,'Публичный перенос'), 'original request retry after reschedule';
 assert not public.submit_inquiry('manual-1','20000000-0000-4000-8000-000000000003','72000000-0000-4000-8000-000000000010','+79990000003',current_date+501,8,null,'Публичный перенос'), 'new date is not original intake payload';
end $$;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ declare a uuid; begin
 select id into a from public.my_inquiries() where brief='Публичный перенос';
 assert (select event_date from public.my_inquiries() where id=a)=current_date+501;
 assert (select count(*) from public.my_inquiry_events(a) where kind='reschedule' and previous_date=current_date+500 and next_date=current_date+501)=1;
 assert (select note from public.my_inquiry_events(a) where kind='reschedule') is null;
 assert public.reschedule_day(a,current_date+502)='missing';
 assert public.reschedule_order(a,gen_random_uuid(),4,current_date+502,'Покупатель не мастер',true)='missing';
 assert not has_function_privilege('anon','public.reschedule_order(uuid,uuid,integer,date,text,boolean)','execute');
end $$;
reset role;
-- Every other actor, including combined technical roles, is denied.
do $$ declare a uuid; actor uuid; begin
 select id into a from public.inquiries where brief='Публичный перенос';
 for actor in select id from auth.users where id::text like '20000000-%' and id::text<>'20000000-0000-4000-8000-000000000001' loop
  perform set_config('request.jwt.claim.sub',actor::text,true);
  set local role authenticated;
  assert public.reschedule_day(a,current_date+502)='missing';
  assert public.reschedule_order(a,gen_random_uuid(),4,current_date+502,'Чужой перенос',true)='missing', 'foreign order denied';
  reset role;
 end loop;
end $$;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000001';
alter table public.audit_logs add constraint reschedule_audit_probe check(action<>'order.rescheduled') not valid;
set local role authenticated;
do $$ declare a public.inquiries; e integer; begin
 select * into a from public.inquiries where brief='Публичный перенос';
 select count(*) into e from public.order_events where inquiry_id=a.id;
 begin
  perform public.reschedule_order(a.id,'72000000-0000-4000-8000-000000000099',a.work_version,current_date+502,'Аудит недоступен',true);
  assert false, 'audit failure must abort';
 exception when check_violation then null; end;
 assert (select event_date from public.inquiries where id=a.id)=a.event_date;
 assert (select work_version from public.inquiries where id=a.id)=a.work_version;
 assert (select count(*) from public.order_events where inquiry_id=a.id)=e;
end $$;
reset role;
alter table public.audit_logs drop constraint reschedule_audit_probe;
delete from public.user_consents where user_id='20000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 assert public.reschedule_order(gen_random_uuid(),gen_random_uuid(),1,current_date+502,'Отозвано согласие',true)='missing';
end $$;
reset role;
rollback;
