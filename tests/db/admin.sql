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

-- Invalid actions must preserve existing roles and leave the audit unchanged.
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000004';
do $$
declare invalid_action text; before_roles jsonb; before_audit jsonb;
begin
  select jsonb_agg(to_jsonb(r) order by r.user_id,r.role) into before_roles from public.user_roles r;
  select jsonb_agg(to_jsonb(a) order by a.id) into before_audit from public.audit_logs a;
  foreach invalid_action in array array[null::text, '', ' ', 'unsupported'] loop
    set local role authenticated;
    assert public.admin_set_role('00000000-0000-4000-8000-000000000002','moderator',invalid_action,'Проверка действия')='invalid',
      'invalid role action must be rejected';
    assert public.admin_set_role('00000000-0000-4000-8000-000000000003','support',invalid_action,'Проверка действия')='invalid';
    reset role;
    assert (select jsonb_agg(to_jsonb(r) order by r.user_id,r.role) from public.user_roles r) is not distinct from before_roles,
      'invalid role action changed roles';
    assert (select jsonb_agg(to_jsonb(a) order by a.id) from public.audit_logs a) is not distinct from before_audit,
      'invalid role action changed audit';
  end loop;
end $$;

-- Invalid content actions must preserve every product field, including publication dates.
do $$
declare invalid_action text; before_products jsonb; before_audit jsonb;
begin
  select jsonb_agg(to_jsonb(p) order by p.id) into before_products from public.products p;
  select jsonb_agg(to_jsonb(a) order by a.id) into before_audit from public.audit_logs a;
  foreach invalid_action in array array[null::text, '', ' ', 'unsupported'] loop
    set local role authenticated;
    assert public.admin_moderate_product(current_setting('test.product_id')::uuid,invalid_action,'Проверка действия')='invalid',
      'invalid content action must be rejected';
    reset role;
    assert (select jsonb_agg(to_jsonb(p) order by p.id) from public.products p) is not distinct from before_products,
      'invalid content action changed products';
    assert (select jsonb_agg(to_jsonb(a) order by a.id) from public.audit_logs a) is not distinct from before_audit,
      'invalid content action changed audit';
  end loop;
end $$;

-- Whitespace-only reasons must leave business data and audit records intact.
do $$
declare blank_reason text; before_state jsonb; after_state jsonb;
begin
  select jsonb_build_object(
    'roles', (select jsonb_agg(to_jsonb(r) order by r.user_id,r.role) from public.user_roles r),
    'sellers', (select jsonb_agg(to_jsonb(s) order by s.id) from public.sellers s),
    'products', (select jsonb_agg(to_jsonb(p) order by p.id) from public.products p),
    'users', (select jsonb_agg(to_jsonb(u) order by u.id) from auth.users u),
    'audit', (select jsonb_agg(to_jsonb(a) order by a.id) from public.audit_logs a)
  ) into before_state;
  foreach blank_reason in array array[null::text, '', ' ', E'\t', E'\n', U&'\00A0', E' \t\n' || U&'\00A0'] loop
    set local role authenticated;
    assert public.admin_set_role('00000000-0000-4000-8000-000000000003','support','grant',blank_reason)='invalid',
      'admin_set_role accepted blank reason';
    assert public.admin_set_seller_status('10000000-0000-4000-8000-000000000001','suspended',blank_reason)='invalid',
      'admin_set_seller_status accepted blank reason';
    assert public.admin_moderate_product(current_setting('test.product_id')::uuid,'hide',blank_reason)='invalid',
      'admin_moderate_product accepted blank reason';
    begin
      perform public.admin_reveal_phone('00000000-0000-4000-8000-000000000003',blank_reason);
      raise exception 'admin_reveal_phone accepted blank reason';
    exception when invalid_parameter_value then null;
    end;
    begin
      perform public.admin_reveal_inquiry_phone(current_setting('test.inquiry_id')::uuid,blank_reason);
      raise exception 'admin_reveal_inquiry_phone accepted blank reason';
    exception when invalid_parameter_value then null;
    end;
    begin
      perform public.review_seller('10000000-0000-4000-8000-000000000001','verify',blank_reason);
      raise exception 'review_seller verify accepted blank reason';
    exception when invalid_parameter_value then null;
    end;
    begin
      perform public.review_seller('10000000-0000-4000-8000-000000000001','reject',blank_reason);
      raise exception 'review_seller reject accepted blank reason';
    exception when invalid_parameter_value then null;
    end;
    reset role;
    select jsonb_build_object(
      'roles', (select jsonb_agg(to_jsonb(r) order by r.user_id,r.role) from public.user_roles r),
      'sellers', (select jsonb_agg(to_jsonb(s) order by s.id) from public.sellers s),
      'products', (select jsonb_agg(to_jsonb(p) order by p.id) from public.products p),
      'users', (select jsonb_agg(to_jsonb(u) order by u.id) from auth.users u),
      'audit', (select jsonb_agg(to_jsonb(a) order by a.id) from public.audit_logs a)
    ) into after_state;
    assert after_state is not distinct from before_state, 'blank reason changed data or audit';
  end loop;
end $$;

-- Public projections exclude inactive cities for guests, owners and other users.
savepoint public_city_access;
update public.cities set active=false where id=(select city_id from public.sellers where slug='test-shop');
set local role anon;
do $$ begin
  assert not exists(select from public.sellers where id='10000000-0000-4000-8000-000000000001'), 'inactive storefront is public';
  assert not exists(select from public.products), 'inactive city products are public';
  assert not exists(select from public.product_photos), 'inactive city photos are public';
  assert not exists(select from public.product_labels), 'inactive city labels are public';
end $$;
reset role;
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$ begin
  assert exists(select from public.my_application());
  assert not exists(select from public.products), 'owner sees inactive products through public table';
  assert not exists(select from public.product_photos), 'owner sees inactive public photos';
  assert not exists(select from public.product_labels), 'owner sees inactive public labels';
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
do $$ begin
  assert not exists(select from public.products), 'other user sees inactive products';
  assert not exists(select from public.product_photos), 'other user sees inactive photos';
  assert not exists(select from public.product_labels), 'other user sees inactive labels';
end $$;
reset role;
rollback to public_city_access;
release savepoint public_city_access;
set local role anon;
do $$ begin
  assert (select count(*) from public.products)=1;
  assert (select count(*) from public.product_photos)=1;
  assert (select count(*) from public.product_labels)=1;
end $$;
reset role;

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
  assert public.admin_reveal_inquiry_phone(inquiry_id,E'\tОбращение клиента\n' || U&'\00A0')='+70000000000';
  assert exists(select from public.audit_logs where action='admin.contact_revealed' and resource='inquiry:'||inquiry_id
    and metadata->>'reason'='Обращение клиента');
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

  assert public.admin_reveal_phone(user3,E'\tОбращение пользователя\n' || U&'\00A0')='+79990000003';
  assert exists(select from public.audit_logs where action='admin.contact_revealed' and resource='user:'||user3
    and metadata->>'reason'='Обращение пользователя');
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
  assert public.admin_set_role('00000000-0000-4000-8000-000000000002','seller','grant','Без проверки')='verification_required';
  assert not exists(select from public.user_roles where user_id='00000000-0000-4000-8000-000000000002' and role='seller');
  assert public.admin_set_role(user3,'seller','grant','Повторная ручная выдача')='verification_required';
  select count(*) into before_audit from public.audit_logs where action='role.granted';
  assert public.admin_set_role(user3,'support','grant',E'\tСтатус поддержки\n' || U&'\00A0')='ok';
  assert exists(select from public.audit_logs where action='role.granted' and resource='user:'||user3
    and metadata->>'reason'='Статус поддержки');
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
  assert public.admin_set_seller_status(shop,'suspended',E'\tНарушение правил\n' || U&'\00A0')='ok';
  assert exists(select from public.audit_logs where action='seller.suspended' and resource='seller:'||shop
    and metadata->>'reason'='Нарушение правил');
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
  assert public.admin_moderate_product(product_id,'hide',E'\tЖалоба на контент\n' || U&'\00A0')='ok';
  assert exists(select from public.audit_logs where action='product.moderated' and resource='product:'||product_id
    and metadata->>'reason'='Жалоба на контент');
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
