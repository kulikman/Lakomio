-- Included in sellers.sql before the seller is suspended (same transaction).
-- test-shop is verified here; shop settings change public projection and audit.
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$
declare city uuid; audits int;
begin
  select id into city from public.cities where name='Волжский';
  assert public.update_seller_profile(city,'test-shop-2','Тест Новый','Новое описание')='ok';
  assert (select slug from public.my_application())='test-shop-2';
  assert (select display_name from public.my_application())='Тест Новый';
  assert (select city_id from public.my_application())=city;
  select count(*) into audits from public.audit_logs where action='seller.profile_updated';
  assert audits=1;

  -- An identical repeat is idempotent and does not add another audit row.
  assert public.update_seller_profile(city,'test-shop-2','Тест Новый','Новое описание')='ok';
  assert (select count(*) from public.audit_logs where action='seller.profile_updated')=1;

  assert public.update_seller_profile(city,'bad slug','Тест',null)='invalid';
  assert public.update_seller_profile(city,'test-shop-2','A',null)='invalid';
  assert public.update_seller_profile(gen_random_uuid(),'test-shop-2','Тест',null)='invalid';
  assert public.update_seller_profile(city,'test-shop-2','Тест',repeat('a',2001))='invalid';
  assert public.update_seller_profile(city,'other-shop','Тест',null)='slug_taken';
  assert public.update_seller_profile(city,'test-shop-2','Тест Новый','Новое описание')='ok';
end $$;
reset role;

set local role anon;
do $$
begin
  assert exists(select from public.sellers where slug='test-shop-2' and display_name='Тест Новый');
  assert not has_function_privilege('anon','public.update_seller_profile(uuid,text,text,text)','EXECUTE');
end $$;
reset role;

set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$
declare city uuid;
begin
  select id into city from public.cities where name='Волгоград';
  assert public.update_seller_profile(city,'test-shop','Тест',null)='ok';
  assert (select slug from public.my_application())='test-shop';
  assert (select about from public.my_application()) is null;
  assert (select count(*) from public.audit_logs where action='seller.profile_updated')=2;
end $$;
reset role;

set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$
declare city uuid;
begin
  select id into city from public.cities where name='Волжский';
  assert public.update_seller_profile(city,'other-shop-2','Модератор',null)='missing';
end $$;
reset role;
