-- Runs after workshop.sql in the same disposable CI transaction.
set local role authenticated;
do $$ declare item uuid:=(select id from public.my_items()); begin
 assert (select count(*) from public.my_customers())=1;
 assert (select requests from public.my_customers())=2;
 assert (select completed from public.my_customers())=1;
 assert public.save_customer('00000000-0000-4000-8000-000000000003','Алёна','Любит вишню');
 assert public.save_customer('00000000-0000-4000-8000-000000000003','Алёна','Любит вишню');
 assert (select preferences from public.my_customers())='Любит вишню';
 assert not public.save_customer('00000000-0000-4000-8000-000000000002','Нет','Чужой');
 assert not has_table_privilege('authenticated','public.private_recipes','SELECT');
 assert not has_table_privilege('authenticated','public.customer_notes','SELECT');
 assert not has_function_privilege('authenticated','public.save_recipe(uuid,uuid,jsonb,text,text,jsonb,boolean)','EXECUTE');
end $$;
reset role;
do $$ declare item uuid:=(select id from public.products); begin
 assert public.save_recipe('00000000-0000-4000-8000-000000000001',item,'{"method":"Секрет"}','Вишня, сливки','Молоко','{"kcal":150,"protein":3,"fat":4,"carbs":22}',true);
 assert not public.save_recipe('00000000-0000-4000-8000-000000000003',item,'{}','Чужой','',null,true);
end $$;
set local role anon;
do $$ begin
 assert not has_table_privilege('anon','public.private_recipes','SELECT');
 assert not exists(select from public.product_labels);
end $$;
reset role;
set local role authenticated;
do $$ declare item uuid:=(select id from public.my_items()); begin
 assert (public.my_recipe(item)->>'method')='Секрет';
 assert public.change_item(item,'publish',null)='ok';
end $$;
reset role;
set local role anon;
do $$ begin
 assert (select allergens from public.product_labels)='Молоко';
 assert (select nutrition->>'kcal' from public.product_labels)='150';
 assert (select to_jsonb(l)::text from public.product_labels l) not like '%Секрет%';
end $$;
reset role;
-- A second verified seller has no history with these customers.
update public.sellers set status='verified',verified_at=now() where slug='other-shop';
insert into public.user_roles(user_id,role) values('00000000-0000-4000-8000-000000000003','seller');
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$ begin
 assert not exists(select from public.my_customers());
 assert public.my_recipe((select id from public.products)) is null;
 assert not public.save_customer('00000000-0000-4000-8000-000000000003','Нет','Чужой');
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$ begin
 assert public.change_item((select id from public.my_items()),'restore',null)='ok';
end $$;
reset role;
do $$ declare item uuid:=(select id from public.products); begin
 assert public.save_recipe('00000000-0000-4000-8000-000000000001',item,'{"method":"Правка"}','Вишня','',null,false);
 assert not exists(select from public.product_labels);
end $$;
