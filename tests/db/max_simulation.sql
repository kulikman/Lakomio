-- Disposable DB. All identities and test orders roll back together.
begin;
insert into auth.users(id) select ('40000000-0041-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,3) n;
insert into public.user_roles(user_id,role) select id,'seller' from auth.users
 where id::text like '40000000-0041-%' and right(id::text,1) in ('1','2');
insert into public.user_consents(user_id,consent_type,document_version)
 select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id::text like '40000000-0041-%';
insert into public.sellers(profile_id,slug,city_id,display_name,status,verified_at)
 select u.id,'max-shop-'||right(u.id::text,1),c.id,'Мастер '||right(u.id::text,1),'verified',now()
 from auth.users u cross join public.cities c where u.id::text like '40000000-0041-%'
 and right(u.id::text,1) in ('1','2') and c.name='Волгоград';
do $$
declare
 owner_id uuid:='40000000-0041-4000-8000-000000000001'; other_id uuid:='40000000-0041-4000-8000-000000000002';
 buyer uuid:='40000000-0041-4000-8000-000000000003'; mailbox uuid:=gen_random_uuid(); attempt uuid; other_attempt uuid;
 token uuid:=gen_random_uuid(); order_id uuid;
begin
 assert not has_table_privilege('authenticated','private.max_sim_links','SELECT');
 assert not has_table_privilege('anon','private.max_sim_messages','SELECT');
 assert not has_function_privilege('authenticated','public.claim_max_sim_dialog(uuid,uuid)','EXECUTE');
 assert not has_function_privilege('authenticated','public.max_sim_messages(uuid)','EXECUTE');
 assert not has_function_privilege('anon','public.seller_max_simulation(text,uuid)','EXECUTE');
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 assert public.seller_max_simulation('start') is null;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 attempt:=(public.seller_max_simulation('start')->>'attempt')::uuid;
 assert (public.seller_max_simulation('start')->>'attempt')::uuid=attempt;
 assert public.seller_max_simulation('confirm',attempt) is null;
 update private.max_sim_links set expires_at=now()-interval '1 minute' where id=attempt;
 assert not public.claim_max_sim_dialog(attempt,mailbox);
 assert public.seller_max_simulation()->>'state'='expired';
 other_attempt:=attempt;
 attempt:=(public.seller_max_simulation('start')->>'attempt')::uuid;
 assert attempt<>other_attempt;
 assert public.claim_max_sim_dialog(attempt,mailbox);
 assert public.claim_max_sim_dialog(attempt,mailbox);
 assert not public.claim_max_sim_dialog(attempt,gen_random_uuid());
 assert public.submit_inquiry('max-shop-1',buyer,gen_random_uuid(),'+79990000003',current_date+4,2,null,'До подтверждения диалога');
 assert not exists(select from public.max_sim_messages(mailbox));
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 assert public.seller_max_simulation('confirm',attempt) is null;
 other_attempt:=(public.seller_max_simulation('start')->>'attempt')::uuid;
 assert not public.claim_max_sim_dialog(other_attempt,mailbox);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 assert public.seller_max_simulation('confirm',attempt)->>'state'='active';
 assert public.submit_inquiry('max-shop-1',buyer,token,'+79990000003',current_date+7,2,null,'Тест MAX');
 assert public.submit_inquiry('max-shop-1',buyer,token,'+79990000003',current_date+7,2,null,'Тест MAX');
 assert public.submit_inquiry('max-shop-2',buyer,gen_random_uuid(),'+79990000003',current_date+9,2,null,'Другая мастерская');
 assert public.create_manual_order(gen_random_uuid(),null,'Клиент',null,'Лично',null,'in_person',current_date+5,null,2,'Ручная запись',null) is not null;
 assert (select count(*)=1 from public.max_sim_messages(mailbox));
 select m.order_id into strict order_id from public.max_sim_messages(mailbox) m;
 assert exists(select from public.notifications where user_id=owner_id and href='/seller/cabinet?tab=orders&order='||order_id);
 assert not exists(select from public.max_sim_messages(gen_random_uuid()));
 delete from public.user_consents where user_id=owner_id and consent_type='terms';
 assert not exists(select from public.max_sim_messages(mailbox));
 insert into public.user_consents(user_id,consent_type,document_version) values(owner_id,'terms','2026-12-13');
 assert public.seller_max_simulation('disconnect',other_attempt) is null;
 assert public.seller_max_simulation('disconnect',attempt)->>'state'='off';
 assert public.submit_inquiry('max-shop-1',buyer,gen_random_uuid(),'+79990000003',current_date+8,2,null,'После отключения');
 assert not exists(select from public.max_sim_messages(mailbox));
 assert not public.claim_max_sim_dialog(attempt,mailbox);
end $$;
rollback;
