begin;
insert into auth.users(id, phone) values ('00000000-0000-4000-8000-000000000001','+79990000001'),('00000000-0000-4000-8000-000000000002','+79990000002'),('00000000-0000-4000-8000-000000000003','+79990000003');
insert into public.user_roles(user_id,role) values ('00000000-0000-4000-8000-000000000002','moderator');
insert into public.sellers(id,profile_id,city_id,slug,display_name)
select '10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',id,'test-shop','Тест' from public.cities where name='Волгоград';
do $$ begin
  assert not has_column_privilege('anon','public.sellers','reviewed_by','SELECT'), 'moderator identity is private';
  assert not has_column_privilege('authenticated','public.sellers','moderator_comment','SELECT'), 'comments are private';
  assert not has_column_privilege('authenticated','public.sellers','status','UPDATE'), 'server decides status';
  assert exists(select from storage.buckets where id='product-drafts' and not public);
end $$;
set local role anon;
do $$ begin assert (select count(id) from public.sellers)=0; end $$;
reset role;
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$ begin
  assert (select slug from public.my_application())='test-shop';
  begin
    perform public.review_seller('10000000-0000-4000-8000-000000000001','verify','Documents checked');
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$ declare empty_reason text; begin
  foreach empty_reason in array array[null::text, '', '   ', E'\t\n', U&'\00A0\202F'] loop
    begin
      perform public.review_seller('10000000-0000-4000-8000-000000000001','verify',empty_reason);
      raise exception 'verification accepted empty reason %', quote_nullable(empty_reason);
    exception when invalid_parameter_value then null;
    end;
  end loop;
end $$;
reset role;
do $$ begin
  assert (select status='pending' and moderator_comment is null from public.sellers where slug='test-shop');
  assert not exists(select from public.user_roles where role='seller');
  assert not exists(select from public.audit_logs where action='seller.verification_reviewed');
end $$;
alter table public.audit_logs add constraint fail_for_test check (action <> 'seller.verification_reviewed');
set local role authenticated;
do $$ begin
  begin
    perform public.review_seller('10000000-0000-4000-8000-000000000001','verify','Documents checked');
    raise exception 'audit must be mandatory';
  exception when check_violation then null;
  end;
end $$;
reset role;
do $$ begin
  assert not exists(select from public.user_roles where role='seller');
  assert (select status from public.sellers)='pending';
end $$;
alter table public.audit_logs drop constraint fail_for_test;
set local role authenticated;
do $$ begin
  assert public.review_seller('10000000-0000-4000-8000-000000000001','verify','Documents checked')='verified';
  assert public.review_seller('10000000-0000-4000-8000-000000000001','reject','duplicate')='already_reviewed';
  assert not exists(select from public.my_application());
end $$;
reset role;
do $$ begin
  assert (select status='verified' and moderator_comment='Documents checked' from public.sellers where slug='test-shop');
  assert (select count(*) from public.user_roles where role='seller')=1;
  assert (select count(*) from public.audit_logs where action='seller.verification_reviewed')=1;
end $$;
set local role anon;
do $$ begin assert (select slug from public.sellers)='test-shop'; end $$;
reset role;
-- The customer never sets the seller ID or customer identity via the public client.
insert into public.user_consents (user_id,consent_type,document_version)
select '00000000-0000-4000-8000-000000000003',t,'2026-12-13' from unnest(array['terms','personal_data']) t;
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
\ir seller_acceptance.sql
\ir seller_tax_guide.sql
reset role;
set local role service_role;
do $$ declare token uuid := gen_random_uuid(); begin
  for i in 1..2 loop
    assert public.submit_inquiry('test-shop','00000000-0000-4000-8000-000000000003',token,'+70000000000',current_date+3,8,2000,'Медовик');
  end loop;
  assert not public.submit_inquiry('other-shop','00000000-0000-4000-8000-000000000003',gen_random_uuid(),'+70000000000',current_date+3,8,null,'Торт');
end $$;
reset role;
set local role authenticated;
do $$ begin
  assert not exists(select from public.inquiries);
  assert not has_table_privilege('authenticated','public.inquiries','INSERT');
  assert not has_function_privilege('authenticated','public.submit_inquiry(text,uuid,uuid,text,date,integer,integer,text)','EXECUTE');
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
-- The seller's consents are recorded by workshop.sql below.
do $$ begin assert not exists(select from public.inquiries); end $$;
reset role;
\ir workshop.sql
\ir customers_recipes.sql
\ir buyer.sql
\ir seller_settings.sql
\ir admin.sql
update public.sellers set status='suspended' where slug='test-shop';
set local role authenticated;
do $$ begin assert not exists(select from public.inquiries); end $$;
reset role;
rollback;
