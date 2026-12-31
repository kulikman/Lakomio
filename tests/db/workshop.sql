-- Included in sellers.sql before suspending seller 1, using the same transaction.
insert into public.user_consents (user_id,consent_type,document_version)
select '00000000-0000-4000-8000-000000000001',t,'2026-12-13' from unnest(array['terms','personal_data']) t;
insert into public.inquiries(seller_id,customer_id,submission_id,phone,event_date,portions,brief)
select seller_id,customer_id,gen_random_uuid(),phone,event_date,4,'Второй' from public.inquiries;
set local role authenticated;
do $$ declare item uuid; first_id uuid; second_id uuid; d date:=current_date+3; begin
  item:=public.save_item(null,'Торт','Шоколадный торт с вишней',250050,24,950,8,'80000000-0000-4000-8000-000000000001');
  assert public.save_item(null,'Торт','Шоколадный торт с вишней',250050,24,950,8,'80000000-0000-4000-8000-000000000001')=item;
  assert public.save_item(null,'Другой','Шоколадный торт с вишней',250050,24,950,8,'80000000-0000-4000-8000-000000000001') is null;
  assert item is not null;
  assert (select count(*) from public.my_items())=1;
  assert not exists(select from public.products);
  assert public.change_item(item,'publish',null)='photo_required';
  assert public.save_item(item,'Торт','Шоколадный торт с вишней',250060,48,null,6,null)=item;
  assert (select price_kopecks from public.my_items())=250060;
  assert not has_table_privilege('authenticated','public.day_limits','UPDATE');
  assert not has_table_privilege('authenticated','public.order_events','INSERT');
  select id into first_id from public.inquiries where portions=8;
  select id into second_id from public.inquiries where portions=4;
  assert public.set_day_limit(d,1)='ok';
  assert public.move_order(first_id,'request_submitted','completed',null,null)='invalid';
  assert public.move_order(first_id,'request_submitted','quoted',250000,'Без надписи')='ok';
  assert public.move_order(first_id,'quoted','confirmed',null,null)='agreement';
  assert public.move_order(first_id,'quoted','confirmed',null,'Согласовано')='ok';
  assert public.move_order(first_id,'quoted','confirmed',null,'Повтор')='stale';
  assert public.move_order(second_id,'request_submitted','clarification',null,null)='ok';
  assert public.move_order(second_id,'clarification','quoted',120000,'Четыре порции')='ok';
  assert public.move_order(second_id,'quoted','confirmed',null,'Согласовано')='full';
  assert public.set_day_limit(d,0)='busy';
  assert (select used from public.workshop_month(d) where day=d)=1;
  assert public.move_order(first_id,'confirmed','cancelled',null,'Перенос')='ok';
  assert public.move_order(second_id,'quoted','confirmed',null,'Согласовано')='ok';
  assert public.move_order(second_id,'confirmed','in_production',null,null)='ok';
  assert public.move_order(second_id,'in_production','ready',null,null)='ok';
  assert public.move_order(second_id,'ready','completed',null,null)='ok';
  assert (select count(*) from public.order_events)=9;
  assert public.set_day_limit(d+1,0)='ok';
end $$;
reset role;
do $$ declare item uuid:=(select id from public.products); photo uuid:=gen_random_uuid(); begin
  assert public.attach_photo('00000000-0000-4000-8000-000000000001',item,photo)='ok';
  assert public.attach_photo('00000000-0000-4000-8000-000000000001',item,gen_random_uuid())='ok';
end $$;
set local role anon;
do $$ begin assert not exists(select from public.product_photos); end $$;
reset role;
set local role authenticated;
do $$ declare item uuid:=(select id from public.my_items()); begin
  assert public.change_item(item,'cover',(select id from public.my_photos() where position=1))='ok';
  assert public.change_item(item,'publish',null)='ok';
end $$;
reset role;
set local role anon;
do $$ begin assert (select count(*) from public.product_photos)=2; end $$;
reset role;
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$ begin
  assert not exists(select from public.my_items());
  assert not exists(select from public.order_events);
  assert not exists(select from public.day_limits);
  assert public.change_item((select id from public.products),'archive',null)='missing';
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$ declare item uuid:=(select id from public.my_items()); begin
  assert public.change_item(item,'archive',null)='ok';
  assert not exists(select from public.products);
  assert public.change_item(item,'restore',null)='ok';
  assert public.change_item(item,'remove',(select id from public.my_photos() where position=0))='ok';
  assert (select count(*) from public.my_photos() where position=0)=1;
end $$;
reset role;

-- Direct reads follow the same consent and city gates as workshop RPCs.
do $$ begin
  assert not has_function_privilege('anon','private.current_workshop_id()','EXECUTE');
  assert has_function_privilege('authenticated','private.current_workshop_id()','EXECUTE');
  assert not has_function_privilege('authenticated','public.workshop_id(uuid)','EXECUTE');
end $$;
set local role authenticated;
do $$ begin
  assert (select count(*) from public.inquiries)=2;
  assert (select count(*) from public.day_limits)=2;
  assert (select count(*) from public.order_events)=9;
end $$;
reset role;
savepoint workshop_access;
delete from public.user_consents where user_id='00000000-0000-4000-8000-000000000001' and consent_type='personal_data';
set local role authenticated;
do $$ begin
  assert not exists(select from public.inquiries), 'inbox visible without personal-data consent';
  assert not exists(select from public.day_limits), 'limits visible without personal-data consent';
  assert not exists(select from public.order_events), 'history visible without personal-data consent';
end $$;
reset role;
rollback to workshop_access;
delete from public.user_consents where user_id='00000000-0000-4000-8000-000000000001' and consent_type='terms';
set local role authenticated;
do $$ begin
  assert not exists(select from public.inquiries), 'inbox visible without terms consent';
  assert not exists(select from public.day_limits), 'limits visible without terms consent';
  assert not exists(select from public.order_events), 'history visible without terms consent';
end $$;
reset role;
rollback to workshop_access;
update public.cities set active=false where id=(select city_id from public.sellers where slug='test-shop');
set local role authenticated;
do $$ begin
  assert not exists(select from public.inquiries), 'inbox visible in inactive city';
  assert not exists(select from public.day_limits), 'limits visible in inactive city';
  assert not exists(select from public.order_events), 'history visible in inactive city';
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$ begin assert (select count(*) from public.my_inquiries())=2; end $$;
reset role;
rollback to workshop_access;
release savepoint workshop_access;
set local role authenticated;
do $$ begin
  assert (select count(*) from public.inquiries)=2;
  assert (select count(*) from public.day_limits)=2;
  assert (select count(*) from public.order_events)=9;
end $$;
reset role;
