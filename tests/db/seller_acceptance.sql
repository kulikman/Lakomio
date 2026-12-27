-- Runs as the authenticated buyer from sellers.sql, with both general consents.
-- A verified seller predating this flow must never acquire a retroactive acceptance.
savepoint legacy_seller;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000001';
do $$ declare city uuid := (select id from public.cities where name='Волгоград');
begin
  begin
    perform public.apply_seller(city,'test-shop','Тест',null,'2026-12-13');
    raise exception 'missing general consents allowed';
  exception when insufficient_privilege then null;
  end;
  insert into public.user_consents(user_id,consent_type,document_version)
    select auth.uid(),t,'2026-12-13' from unnest(array['terms','personal_data']) t;
  assert public.apply_seller(city,'test-shop','Тест',null,'2026-12-13') is null;
  assert not exists(select from public.user_consents where consent_type='seller_terms');
end $$;
rollback to savepoint legacy_seller;
release savepoint legacy_seller;

do $$
declare city uuid := (select id from public.cities where name='Волгоград'); version text;
begin
  assert not exists(select from public.user_consents where consent_type='seller_terms');
  assert not coalesce(has_function_privilege('authenticated',
    to_regprocedure('public.apply_seller(uuid,text,text,text)'), 'EXECUTE'), false),
    'a submission must identify the accepted edition';
  assert not has_function_privilege('anon','public.apply_seller(uuid,text,text,text,text)','EXECUTE');
  begin
    insert into public.user_consents(user_id,consent_type,document_version)
      values(auth.uid(),'seller_terms','2026-12-13');
    raise exception 'acceptance requires a successful application';
  exception when insufficient_privilege then null;
  end;
  foreach version in array array[null::text,'','2026-01-01'] loop
    begin
      perform public.apply_seller(city,'other-shop','Мастер',null,version);
      raise exception 'accepted an invalid edition: %',version;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform public.apply_seller(city,'test-shop','Мастер',null,'2026-12-13');
    raise exception 'accepted a duplicate storefront slug';
  exception when unique_violation then null;
  end;
  begin
    perform public.apply_seller(null,'other-shop','Мастер',null,'2026-12-13');
    raise exception 'accepted a missing city';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- Force the last write to fail. The application and its audit must roll back with it.
alter table public.user_consents add constraint fail_seller_acceptance
  check (consent_type <> 'seller_terms');
set local role authenticated;
do $$ begin
  begin
    perform public.apply_seller((select id from public.cities where name='Волгоград'),
      'other-shop','Мастер',null,'2026-12-13');
    raise exception 'application survived a failed acceptance write';
  exception when check_violation then null;
  end;
end $$;
reset role;
alter table public.user_consents drop constraint fail_seller_acceptance;
do $$ begin
  assert not exists(select from public.sellers where profile_id=auth.uid());
  assert not exists(select from public.user_consents where consent_type='seller_terms');
  assert not exists(select from public.audit_logs where action='seller.verification_submitted');
end $$;

set local role authenticated;
do $$ declare city uuid := (select id from public.cities where name='Волгоград'); new_id uuid;
begin
  new_id := public.apply_seller(city,'other-shop','Мастер',null,'2026-12-13');
  assert new_id is not null;
  assert (select status from public.my_application() where id=new_id)='pending';
  assert exists(select from public.user_consents where user_id=auth.uid() and
    consent_type='seller_terms' and document_version='2026-12-13' and accepted_at=now());
  assert public.apply_seller(city,'other-shop','Мастер',null,'2026-12-13') is null;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.audit_logs where action='seller.verification_submitted')=1;
end $$;
-- An earlier acceptance of the same edition keeps its original date on resubmission.
update public.user_consents set accepted_at='2026-12-14T08:30:00Z' where consent_type='seller_terms';
update public.sellers set status='rejected' where slug='other-shop';
set local role authenticated;
do $$ begin
  assert public.apply_seller((select id from public.cities where name='Волгоград'),
    'other-shop','Мастер',null,'2026-12-13') is not null;
  assert (select status from public.my_application())='pending';
  assert (select count(*)=1 and min(accepted_at)='2026-12-14T08:30:00Z'
    from public.user_consents where consent_type='seller_terms');
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$ begin
  assert not exists(select from public.user_consents where consent_type='seller_terms');
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
