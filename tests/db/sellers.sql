begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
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
    perform public.review_seller('10000000-0000-4000-8000-000000000001','verify',null);
    raise exception 'expected role check';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
alter table public.audit_logs add constraint fail_for_test check (action <> 'seller.verification_reviewed');
set local role authenticated;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$ begin
  begin
    perform public.review_seller('10000000-0000-4000-8000-000000000001','verify',null);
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
  assert public.review_seller('10000000-0000-4000-8000-000000000001','verify',null)='verified';
  assert public.review_seller('10000000-0000-4000-8000-000000000001','reject','duplicate')='already_reviewed';
  assert not exists(select from public.my_application());
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.user_roles where role='seller')=1;
  assert (select count(*) from public.audit_logs where action='seller.verification_reviewed')=1;
end $$;
set local role anon;
do $$ begin assert (select slug from public.sellers)='test-shop'; end $$;
reset role;
rollback;
