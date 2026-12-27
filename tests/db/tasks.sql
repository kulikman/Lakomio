-- Run after sellers.sql in the disposable lakomio_test database.
begin;
do $$ begin
 assert not has_table_privilege('anon','public.workshop_tasks','select');
 assert not has_table_privilege('authenticated','public.workshop_tasks','insert');
 assert not has_table_privilege('authenticated','public.workshop_tasks','update');
 assert not has_table_privilege('authenticated','public.workshop_tasks','delete');
 assert not has_function_privilege('anon','public.create_workshop_task(uuid,text,text,text,uuid)','execute');
 assert private.task_deadline('2027-03-14T02:30','America/New_York') is null, 'nonexistent clock time';
 assert private.task_deadline('2027-03-14T03:30','America/New_York')='2027-03-14 07:30Z'::timestamptz;
end $$;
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
select public.submit_inquiry('manual-1','20000000-0000-4000-8000-000000000003',gen_random_uuid(),'+79990000003',current_date+3,8,null,'Покупатель задачи');
set local role authenticated;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000001';
do $$ declare a uuid; b uuid; c uuid; o uuid; v integer; before_count integer; begin
 c:=public.save_external_customer(null,gen_random_uuid(),'Клиент дела',null,null,'');
 o:=public.create_manual_order(gen_random_uuid(),c,'',null,null,'','phone',current_date+3,null,null,'Для задачи',10000);
 a:=public.create_workshop_task('70000000-0000-4000-8000-000000000001','  Купить коробки  ','2026-01-02T09:30','',null);
 assert a is not null;
 assert (select title from public.workshop_tasks where id=a)='Купить коробки';
 assert (select due_at from public.workshop_tasks where id=a)='2026-01-02 06:30Z'::timestamptz, 'city timezone';
 assert public.create_workshop_task('70000000-0000-4000-8000-000000000001','Купить коробки','2026-01-02T09:30','',null)=a, 'retry';
 assert public.create_workshop_task('70000000-0000-4000-8000-000000000001','Другие коробки','2026-01-02T09:30','',null) is null, 'changed retry';
 assert public.create_workshop_task(gen_random_uuid(),'Дело','2026-02-30T09:30','',null) is null;
 assert public.create_workshop_task(gen_random_uuid(),U&'\00A0','2026-01-02T09:30','',null) is null;
 assert public.create_workshop_task(gen_random_uuid(),'Дело','2026-01-02T24:00','',null) is null;
 assert public.create_workshop_task(gen_random_uuid(),'Дело','2026-01-02T09:30','order',gen_random_uuid()) is null;
 assert public.create_workshop_task(gen_random_uuid(),'Дело','2026-01-02T09:30','account',c) is null;
 b:=public.create_workshop_task(gen_random_uuid(),'Уточнить дизайн','2027-01-02T12:00','order',o);
 assert b is not null;
 assert public.create_workshop_task(gen_random_uuid(),'Ответить','2027-01-02T12:00','account','20000000-0000-4000-8000-000000000003') is not null;
 assert public.create_workshop_task(gen_random_uuid(),'Позвонить','2027-01-02T12:00','external',c) is not null;
 assert public.change_workshop_task(a,1,false,'2027-01-03T11:00')='ok';
 assert public.change_workshop_task(a,1,false,'2027-01-03T11:00')='ok', 'retry same reschedule';
 assert public.change_workshop_task(a,1,true,null)='stale', 'stale completion cannot hide new deadline';
 assert public.change_workshop_task(a,1,false,'2028-01-03T11:00')='stale';
 assert public.change_workshop_task(a,2,true,null)='ok';
 assert public.change_workshop_task(a,2,true,null)='ok', 'completion retry';
 assert public.change_workshop_task(a,3,false,'2028-01-03T11:00')='completed';
 assert (select version from public.workshop_tasks where id=a)=3;
 assert (select stage from public.inquiries where id=o)='quoted', 'tasks never change order';
 assert not exists(select from public.order_events where inquiry_id=o and stage<>'quoted');
 begin
  update public.workshop_tasks set title='Обход';
  assert false, 'direct writes must be denied';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Other master, buyer and combined technical roles cannot read or change private tasks.
do $$ declare actor uuid; a uuid; o uuid; c uuid; begin
 select id into o from public.inquiries where external_customer_id is not null limit 1;
 select id into c from public.external_customers limit 1;
 select id into a from public.workshop_tasks limit 1;
 for actor in select id from auth.users where id::text like '20000000-%' and id::text<>'20000000-0000-4000-8000-000000000001' loop
  perform set_config('request.jwt.claim.sub',actor::text,true);
  set local role authenticated;
  assert not exists(select from public.workshop_tasks), 'private tasks hidden';
  assert public.change_workshop_task(a,1,true,null)='missing';
  assert public.create_workshop_task(gen_random_uuid(),'Чужое дело','2027-01-02T12:00','order',
    o) is null;
  assert public.create_workshop_task(gen_random_uuid(),'Чужой клиент','2027-01-02T12:00','external',c) is null;
  reset role;
 end loop;
end $$;
-- Audit failure rolls back the task.
alter table public.audit_logs add constraint task_audit_probe check(action not in ('task.created','task.rescheduled','task.completed')) not valid;
set local role authenticated;
set local "request.jwt.claim.sub"='20000000-0000-4000-8000-000000000001';
do $$ begin
 begin
  perform public.create_workshop_task('70000000-0000-4000-8000-000000000099','Сбой аудита','2027-01-02T12:00','',null);
  assert false, 'audit failure must abort';
 exception when check_violation then null; end;
 assert not exists(select from public.workshop_tasks where submission_id='70000000-0000-4000-8000-000000000099');
end $$;
do $$ declare t public.workshop_tasks; begin
 select * into t from public.workshop_tasks where completed_at is null limit 1;
 begin
  perform public.change_workshop_task(t.id,t.version,false,'2029-01-02T12:00');
  assert false, 'reschedule audit failure must abort';
 exception when check_violation then null; end;
 begin
  perform public.change_workshop_task(t.id,t.version,true,null);
  assert false, 'completion audit failure must abort';
 exception when check_violation then null; end;
 assert (select version from public.workshop_tasks where id=t.id)=t.version;
 assert (select due_at from public.workshop_tasks where id=t.id)=t.due_at;
 assert (select completed_at from public.workshop_tasks where id=t.id) is null;
end $$;
reset role;
alter table public.audit_logs drop constraint task_audit_probe;
-- Revocation is enforced on reads and RPC, not just the page.
delete from public.user_consents where user_id='20000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 assert not exists(select from public.workshop_tasks), 'revoked consent hides tasks';
 assert public.create_workshop_task(gen_random_uuid(),'Закрыто','2027-01-02T12:00','',null) is null;
end $$;
reset role;
rollback;
