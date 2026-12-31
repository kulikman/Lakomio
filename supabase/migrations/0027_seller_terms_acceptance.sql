-- Acceptance in the seller role is recorded only by a successful application.
alter policy "Users add own consents" on public.user_consents
  with check ((select auth.uid()) = user_id and consent_type <> 'seller_terms');

create function public.apply_seller(p_city uuid, p_slug text, p_name text, p_about text, p_terms_version text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  current_version constant text := '2026-12-13';
  result_id uuid;
begin
  if actor is null or not exists(select from public.cities where id=p_city and active)
    or (select count(distinct consent_type) from public.user_consents where user_id=actor
        and document_version=current_version and consent_type in ('terms','personal_data')) <> 2
  then raise insufficient_privilege; end if;
  if p_terms_version is distinct from current_version then
    raise invalid_parameter_value using message='seller_terms_version_mismatch';
  end if;

  insert into public.sellers(profile_id,city_id,slug,display_name,about)
    values (actor,p_city,p_slug,p_name,p_about)
  on conflict (profile_id) do update set
    city_id=p_city,slug=p_slug,display_name=p_name,about=p_about,status='pending',
    moderator_comment=null,reviewed_by=null,reviewed_at=null,applied_at=now()
    where sellers.status='rejected'
  returning id into result_id;
  if result_id is not null then
    insert into public.audit_logs(user_id,action,resource)
      values(actor,'seller.verification_submitted','seller:'||result_id);
    insert into public.user_consents(user_id,consent_type,document_version)
      values(actor,'seller_terms',p_terms_version)
      on conflict (user_id,consent_type,document_version) do nothing;
  end if;
  return result_id;
end $$;

revoke all on function public.apply_seller(uuid,text,text,text,text) from public, anon;
grant execute on function public.apply_seller(uuid,text,text,text,text) to authenticated;
drop function public.apply_seller(uuid,text,text,text);
