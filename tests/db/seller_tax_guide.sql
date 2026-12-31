-- Included inside sellers.sql after general and seller terms have been exercised.
do $$ declare city uuid := (select id from public.cities where name='Волгоград');
begin
  assert not exists(select from public.seller_tax_guides), 'legacy applications have no answer';
  assert not has_table_privilege('anon','public.seller_tax_guides','SELECT');
  assert public.save_seller_tax_guide(null,null,'none','intro');
  assert public.save_seller_tax_guide('none','intro','none','check');
  assert not public.save_seller_tax_guide('none','intro','npd','intro'), 'stale tab overwrote progress';
  assert not has_table_privilege('authenticated','public.seller_tax_guides','UPDATE');
  perform public.apply_seller_with_status(city,'other-shop','Мастер',null,'2026-12-13','other');
  assert (select step from public.seller_tax_guides)='check', 'retry reset progress';
end $$;
reset role;
update public.sellers set status='rejected' where slug='other-shop';
set local role authenticated;
do $$ declare city uuid := (select id from public.cities where name='Волгоград');
begin
  begin
    perform public.apply_seller_with_status(city,'other-shop','Мастер',null,'2026-12-13','invalid');
    raise exception 'invalid answer accepted';
  exception when check_violation then null; end;
  assert (select status from public.my_application())='rejected', 'application must be atomic';
  assert public.apply_seller_with_status(city,'other-shop','Мастер',null,'2026-12-13','npd') is not null;
  assert (select tax_status from public.seller_tax_guides)='npd';
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000002';
do $$ begin
  assert not exists(select from public.seller_tax_guides), 'another user saw private answer';
  assert not public.save_seller_tax_guide(null,null,'npd','intro'), 'user has no storefront';
end $$;
set local "request.jwt.claim.sub"='00000000-0000-4000-8000-000000000003';
