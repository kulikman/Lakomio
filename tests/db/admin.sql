-- Included in sellers.sql before the seller is suspended (same transaction).
-- Admin console RPCs: role checks, phone masking/reveal, seller status, roles, content.
insert into auth.users(id, phone) values ('00000000-0000-4000-8000-000000000004','+79990000004');
insert into public.user_roles(user_id, role) values ('00000000-0000-4000-8000-000000000004','admin');
update public.profiles set display_name='Алёна', city_id=(select id from public.cities where name='Волгоград')
  where id='00000000-0000-4000-8000-000000000003';
select set_config('test.inquiry_id', id::text, true) from public.inquiries limit 1;

do $$
declare v_id uuid := (select id from public.products where seller_id='10000000-0000-4000-8000-000000000001' limit 1);
begin
  update public.products set status='published', published_at=now() where id=v_id;
  perform set_config('test.product_id', v_id::text, true);
  insert into public.product_labels(product_id, composition, allergens)
    values (v_id, 'Тесто, крем', 'Молоко')
    on conflict (product_id) do update set composition=excluded.composition, allergens=excluded.allergens;
end $$;

-- Non-admin roles are rejected by admin-only functions.
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$
begin
  begin
    perform public.admin_find_users('Алёна');
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_set_role('00000000-0000-4000-8000-000000000003','support','grant','Проверка');
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_set_seller_status('10000000-0000-4000-8000-000000000001','suspended','Проверка');
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Moderator can read support inquiry and reveal its phone, but not user-admin functions.
do $$
declare inquiry_id uuid := current_setting('test.inquiry_id')::uuid;
begin
  assert exists(select from public.admin_inquiry(inquiry_id));
  assert (select masked_phone from public.admin_inquiry(inquiry_id)) like '+7%';
  assert public.admin_reveal_inquiry_phone(inquiry_id,'Обращение клиента')='+70000000000';
  assert exists(select from public.audit_logs where action='admin.contact_revealed' and resource='inquiry:'||inquiry_id);
  begin
    perform public.admin_reveal_inquiry_phone(inquiry_id,' ');
    raise exception 'expected reason check';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Buyer cannot call support projections or reveal phones.
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$
begin
  begin
    perform public.admin_inquiry(current_setting('test.inquiry_id')::uuid);
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_reveal_inquiry_phone(current_setting('test.inquiry_id')::uuid,'Проверка');
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Admin: user search/card, phone reveal and role management.
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000004';
do $$
declare
  user3 uuid := '00000000-0000-4000-8000-000000000003';
  before_audit int;
begin
  assert (select count(*) from public.admin_find_users('Алёна'))=1;
  assert (select id from public.admin_find_users('+79990000003'))=user3;
  assert (select id from public.admin_find_users(user3::text))=user3;
  assert (select masked_phone from public.admin_find_users(user3::text))='+7 ••• ••• 00 03';
  assert not exists(select from public.admin_find_users(''));
  assert (select seller_slug from public.admin_user_card(user3))='other-shop';
  assert (select masked_phone from public.admin_user_card(user3))='+7 ••• ••• 00 03';

  assert public.admin_reveal_phone(user3,'Обращение пользователя')='+79990000003';
  assert exists(select from public.audit_logs where action='admin.contact_revealed' and resource='user:'||user3);
  begin
    perform public.admin_reveal_phone(user3,'');
    raise exception 'expected reason check';
  exception when invalid_parameter_value then null;
  end;

  assert public.admin_set_role(user3,'support','bad','Причина')='invalid';
  assert public.admin_set_role(user3,'support','grant','')='invalid';
  assert public.admin_set_role('00000000-0000-4000-8000-000000000004','support','grant','Себе')='self';
  assert public.admin_set_role('00000000-0000-4000-8000-000000000099','support','grant','Нет')='missing';
  select count(*) into before_audit from public.audit_logs where action='role.granted';
  assert public.admin_set_role(user3,'support','grant','Статус поддержки')='ok';
  assert (select count(*) from public.audit_logs where action='role.granted')=before_audit+1;
  assert public.admin_set_role(user3,'support','grant','Повтор')='ok';
  assert (select count(*) from public.audit_logs where action='role.granted')=before_audit+1;
  assert public.admin_set_role(user3,'support','revoke','Снятие')='ok';
  assert public.admin_set_role(user3,'support','revoke','Повтор')='ok';
  assert exists(select from public.audit_logs where action='role.revoked' and resource='user:'||user3);
end $$;
reset role;

do $$
declare user3 uuid := '00000000-0000-4000-8000-000000000003';
begin
  assert not exists(select from public.user_roles where user_id=user3 and role='support');
  assert exists(select from public.user_roles where user_id=user3 and role='seller');
  assert (select count(*) from public.user_roles where user_id=user3 and role='support')=0;
  assert (select count(*) from public.audit_logs where action='role.granted' and resource='user:'||user3)=1;
  assert (select count(*) from public.audit_logs where action='role.revoked' and resource='user:'||user3)=1;
end $$;

-- Admin: seller status transitions, audit and public projection.
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000004';
do $$
declare shop uuid := '10000000-0000-4000-8000-000000000001';
begin
  assert public.admin_set_seller_status(shop,'suspended','')='invalid';
  assert public.admin_set_seller_status(gen_random_uuid(),'suspended','Причина')='missing';
  assert public.admin_set_seller_status(shop,'pending'::public.seller_status,'Причина')='invalid';
  assert public.admin_set_seller_status(shop,'suspended','Нарушение правил')='ok';
  assert public.admin_set_seller_status(shop,'suspended','Повтор')='ok';
  assert exists(select from public.audit_logs where action='seller.suspended' and resource='seller:'||shop);
end $$;
reset role;

set local role anon;
do $$ begin assert not exists(select from public.sellers where id='10000000-0000-4000-8000-000000000001'); end $$;
reset role;

set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000004';
do $$
declare shop uuid := '10000000-0000-4000-8000-000000000001';
begin
  assert public.admin_set_seller_status(shop,'verified','Проверка завершена')='ok';
  assert public.admin_set_seller_status(shop,'verified','Повтор')='ok';
  assert exists(select from public.audit_logs where action='seller.restored' and resource='seller:'||shop);
end $$;
reset role;

-- Admin/moderator content moderation: hide published, then return to draft.
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$
declare product_id uuid := current_setting('test.product_id')::uuid;
begin
  assert public.admin_moderate_product(product_id,'hide','')='invalid';
  assert public.admin_moderate_product(gen_random_uuid(),'hide','Причина')='missing';
  assert public.admin_moderate_product(product_id,'hide','Жалоба на контент')='ok';
  assert public.admin_moderate_product(product_id,'hide','Повтор')='transition';
end $$;
reset role;

set local role anon;
do $$ begin
  assert not exists(select from public.products where id=current_setting('test.product_id')::uuid);
  assert not exists(select from public.product_labels);
end $$;
reset role;

do $$
declare product_id uuid := current_setting('test.product_id')::uuid;
begin
  assert (select status from public.products where id=product_id)='archived';
  assert (select published_at from public.products where id=product_id) is null;
end $$;

set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$
declare product_id uuid := current_setting('test.product_id')::uuid;
begin
  assert public.admin_moderate_product(product_id,'draft','Вернуть на доработку')='ok';
  assert public.admin_moderate_product(product_id,'hide','Черновик')='transition';
end $$;
reset role;

set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$
begin
  begin
    perform public.admin_moderate_product(current_setting('test.product_id')::uuid,'draft','Чужой');
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
declare product_id uuid := current_setting('test.product_id')::uuid;
begin
  assert (select status from public.products where id=product_id)='draft';
  assert (select count(*) from public.audit_logs where action='product.moderated' and resource='product:'||product_id)=2;
end $$;

-- anon has no execute rights on admin RPCs.
set local role anon;
do $$ begin
  assert not has_function_privilege('anon','public.admin_find_users(text)','EXECUTE');
  assert not has_function_privilege('anon','public.admin_set_role(uuid,public.app_role,text,text)','EXECUTE');
  assert not has_function_privilege('anon','public.admin_reveal_phone(uuid,text)','EXECUTE');
  assert not has_function_privilege('anon','public.admin_reveal_inquiry_phone(uuid,text)','EXECUTE');
  assert not has_function_privilege('anon','public.admin_inquiry(uuid)','EXECUTE');
end $$;
reset role;

-- Review moderation follows the same union-of-roles rule and returns no CRM fields.
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$ begin
 begin perform public.admin_shop_reviews(); raise exception 'expected review role check'; exception when insufficient_privilege then null; end;
 begin perform public.admin_moderate_review(gen_random_uuid(),'published','hidden','Причина'); raise exception 'expected review role check'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 assert not has_function_privilege('anon','public.admin_shop_reviews(integer)','EXECUTE');
 assert not has_function_privilege('anon','public.admin_moderate_review(uuid,text,text,text)','EXECUTE');
end $$;
reset role;
