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
do $$ declare d date:=date_trunc('week',current_date+21)::date; a uuid; b uuid; c uuid; r jsonb; before_count integer; begin
 assert public.save_workshop_calendar(array[1,2,3,4,5],2,3,0,0)='ok';
 assert public.save_workshop_calendar(array[1,2,3,4,5],2,3,0,0)='ok';
 assert public.save_workshop_calendar(array[1],1,1,0,0)='stale';
 assert public.booking_day('manual-1',d)='open';
 assert public.booking_day('manual-1',d+5)='closed';
 assert public.set_day_override(d+6,3,0)='ok';
 assert public.set_day_override(d+6,4,0)='stale';
 assert public.set_day_override(d+6,3,0)='ok';
 assert public.set_day_override(d+6,null,1)='ok';
 assert public.set_day_limit(d+5,1)='ok';
 assert public.booking_day('manual-1',d+5)='open', 'date exception opens weekend';
 assert public.set_day_limit(d+5,null)='ok';
 assert public.booking_day('manual-1',d+5)='closed';
 assert public.add_workshop_vacation('71000000-0000-4000-8000-000000000001',d,d+1)='ok';
 assert public.add_workshop_vacation('71000000-0000-4000-8000-000000000001',d,d+1)='ok';
 assert public.booking_day('manual-1',d)='closed';
 assert public.set_day_limit(d,5)='ok';
 assert public.booking_day('manual-1',d)='closed', 'vacation overrides date exception';
 select id into a from public.workshop_vacations;
 assert public.cancel_workshop_vacation(a)='ok';
 assert public.cancel_workshop_vacation(a)='ok';
 assert public.booking_day('manual-1',d)='open';
 assert public.save_workshop_calendar(array[1,2,3,4,5,6,7],2,1,2,1)='ok';
 assert public.booking_day('manual-1',(now() at time zone 'Europe/Volgograd')::date)='too_soon';
 c:=public.save_external_customer(null,gen_random_uuid(),'Повторный клиент',null,null,'');
 a:=public.create_manual_order(gen_random_uuid(),c,'',null,null,'','phone',d,null,8,'Исходный торт',100000);
 assert public.move_order(a,'quoted','confirmed',null,'Согласовано')='ok';
 assert public.move_order(a,'confirmed','in_production',null,null)='ok';
 assert public.move_order(a,'in_production','ready',null,null)='ok';
 assert public.move_order(a,'ready','completed',null,null)='ok';
 assert public.booking_day('manual-1',d+1)='week_full', 'weekly limit enforced';
 assert public.save_workshop_calendar(array[1,2,3,4,5,6,7],2,0,2,2)='busy';
 assert public.add_workshop_vacation(gen_random_uuid(),d,d+2)='busy';
 assert public.set_day_limit(d,0)='busy';
 r:=public.repeat_order(a,'71000000-0000-4000-8000-000000000002',d+7,null,10,'Новый торт',200000,'Новые условия');
 assert r->>'code'='ok',r::text;
 b:=(r->>'id')::uuid;
 assert (select stage from public.inquiries where id=b)='quoted';
 assert (select repeat_of from public.inquiries where id=b)=a;
 assert (select external_customer_id from public.inquiries where id=b)=c;
 assert (select count(*) from public.external_customers)=1, 'no duplicate contact';
 assert public.repeat_order(a,'71000000-0000-4000-8000-000000000002',d+7,null,10,'Новый торт',200000,'Новые условия')=r;
 assert public.repeat_order(a,'71000000-0000-4000-8000-000000000002',d+7,null,10,'Другой торт',200000,'Новые условия')->>'code'='invalid';
 assert public.repeat_order(a,gen_random_uuid(),d+1,null,10,'Торт',200000,'Условия')->>'code'='week_full';
 assert public.repeat_order(a,gen_random_uuid(),current_date-1,null,10,'Торт',200000,'Условия')->>'code'='past';
 assert public.repeat_order(b,gen_random_uuid(),d+7,null,10,'Торт',200000,'Условия')->>'code'='missing', 'only handed-over source';
 assert (select stage from public.inquiries where id=a)='completed';
 assert (select price_kopecks from public.inquiries where id=a)=100000;
 assert public.move_order(b,'quoted','confirmed',null,'Согласовано')='ok';
 assert public.booking_day('manual-1',d+8)='week_full';
 assert public.move_order(b,'confirmed','cancelled',null,'Клиент отменил')='ok';
 assert public.booking_day('manual-1',d+8)='open';
 assert (select count(*) from public.my_customers() where customer_id=c)=1;
end $$;
reset role;
set local role authenticated;
do $$ declare w date:=date_trunc('week',make_date(extract(year from current_date)::integer+2,1,1)::timestamp)::date; o uuid; begin
 o:=public.create_manual_order(gen_random_uuid(),null,'Граница года',null,null,'','phone',w,null,8,'Торт на границе года',100000);
 assert public.move_order(o,'quoted','confirmed',null,'Согласовано')='ok';
 assert public.booking_day('manual-1',w+6)='week_full', 'week capacity spans year and month';
 assert (select week_used from public.workshop_month(w+6) where day=w+6)=1;
end $$;
reset role;
-- A native buyer is linked internally, never impersonated by a new public inquiry.
select public.submit_inquiry('manual-1','20000000-0000-4000-8000-000000000003',gen_random_uuid(),'+79990000003',current_date+50,8,null,'Аккаунт источник');
update public.inquiries set stage='completed',price_kopecks=100000 where brief='Аккаунт источник';
set local role authenticated;
do $$ declare a uuid; b uuid; r jsonb; d date:=current_date+60; begin
 select id into a from public.inquiries where brief='Аккаунт источник';
 r:=public.repeat_order(a,'71000000-0000-4000-8000-000000000003',d,null,8,'Аккаунт повтор',150000,'Уточнено');
 assert r->>'code'='ok',r::text;
 b:=(r->>'id')::uuid;
 assert (select customer_id from public.inquiries where id=b) is null;
 assert (select repeat_customer_id from public.inquiries where id=b)='20000000-0000-4000-8000-000000000003';
 assert (select requests from public.my_customers() where customer_kind='account')=2;
 assert (select count(*) from public.notifications where user_id='20000000-0000-4000-8000-000000000003')=0;
end $$;
reset role;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin
 assert not exists(select from public.my_inquiries() where brief='Аккаунт повтор');
 assert not exists(select from public.inquiries where repeat_of is not null), 'private repeats hidden from buyer';
 assert not exists(select from public.workshop_calendar), 'calendar private';
 assert public.save_workshop_calendar(array[1],1,1,0,0)='missing';
end $$;
reset role;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$ begin
 assert not exists(select from public.workshop_calendar), 'calendar private';
 assert not exists(select from public.workshop_vacations);
 assert public.repeat_order((select id from public.inquiries limit 1),gen_random_uuid(),current_date+60,null,8,'Чужой',100000,'Условия')->>'code'='missing';
end $$;
reset role;
-- Combined platform roles do not gain private CRM access.
reset role;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000004';
do $$ declare private_order uuid; begin
 select id into private_order from public.inquiries where brief='Аккаунт повтор';
 set local role authenticated;
 assert not exists(select from public.admin_inquiry(private_order));
 assert not exists(select from public.inquiries where repeat_of is not null);
 assert not exists(select from public.workshop_calendar), 'calendar private';
 assert not exists(select from public.workshop_vacations);
 reset role;
end $$;
-- Failed audit aborts all writes, including the initial quote and setting version.
alter table public.audit_logs add constraint repeat_audit_probe check(action not in ('order.repeated','calendar.rules','calendar.vacation')) not valid;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ declare a uuid; before_version integer; before_count integer; r jsonb; begin
 select id into a from public.inquiries where brief='Исходный торт';
 select version into before_version from public.workshop_calendar;
 select count(*) into before_count from public.inquiries;
 begin
  r:=public.repeat_order(a,gen_random_uuid(),current_date+100,null,8,'Сбой записи',100000,'Новые условия');
  assert false, 'repeat audit must abort';
 exception when check_violation then null; end;
 assert (select count(*) from public.inquiries)=before_count;
 begin
  perform public.save_workshop_calendar(array[1,2,3,4,5,6,7],9,9,0,before_version);
  assert false, 'rules audit must abort';
 exception when check_violation then null; end;
 assert (select version from public.workshop_calendar)=before_version;
 begin
  perform public.add_workshop_vacation('71000000-0000-4000-8000-000000000099',current_date+200,current_date+201);
  assert false, 'vacation audit must abort';
 exception when check_violation then null; end;
 assert not exists(select from public.workshop_vacations where submission_id='71000000-0000-4000-8000-000000000099');
end $$;
reset role;
alter table public.audit_logs drop constraint repeat_audit_probe;
-- Revocation closes reads and commands immediately.
delete from public.user_consents where user_id='20000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 assert not exists(select from public.workshop_calendar), 'calendar private';
 assert not exists(select from public.workshop_vacations);
 assert public.save_workshop_calendar(array[1],1,1,0,0)='missing';
end $$;
reset role;
rollback;
