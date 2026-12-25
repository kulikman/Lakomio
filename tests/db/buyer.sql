-- Included in sellers.sql before the seller is suspended (same transaction).
-- At this point buyer user ...003 has two requests to test-shop: one cancelled,
-- one completed (see workshop.sql / customers_recipes.sql).
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$
declare first_id uuid;
begin
  assert (select count(*) from public.my_inquiries())=2;
  assert not exists(select from public.my_inquiries() where seller_slug <> 'test-shop');
  select id into first_id from public.my_inquiries() order by portions desc limit 1;
  assert (select count(*) from public.my_inquiry_events(first_id)) >= 3;
  assert not exists(select from public.my_inquiry_events(gen_random_uuid()));
  assert not exists(
    select from public.my_inquiry_events(first_id)
    where stage not in ('quoted','declined','cancelled') and note is not null
  );
  assert exists(select from public.notifications where user_id='00000000-0000-4000-8000-000000000003');
  assert not exists(select from public.notifications where user_id <> '00000000-0000-4000-8000-000000000003');
end $$;
reset role;

set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$ begin
  assert not exists(select from public.my_inquiries());
  assert exists(select from public.notifications where user_id='00000000-0000-4000-8000-000000000001');
end $$;
reset role;

set local role anon;
do $$ begin
  assert not has_function_privilege('anon','public.my_inquiries()','EXECUTE');
  assert not has_function_privilege('anon','public.my_inquiry_events(uuid)','EXECUTE');
end $$;
reset role;
