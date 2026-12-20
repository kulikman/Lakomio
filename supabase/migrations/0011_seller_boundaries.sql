-- Public catalog joins only need this projection. No client updates review fields.
revoke all on public.sellers from public, anon, authenticated;
grant select (id, city_id, slug, display_name, about, status) on public.sellers to anon, authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('product-drafts','product-drafts',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false;

create function public.my_application()
returns table(id uuid, city_id uuid, slug text, display_name text, about text,
              status public.seller_status, verified_at timestamptz, applied_at timestamptz, moderator_comment text)
language sql stable security definer set search_path = '' as $$
  select s.id,s.city_id,s.slug,s.display_name,s.about,s.status,s.verified_at,s.applied_at,
    case when s.status='rejected' then s.moderator_comment end
  from public.sellers s where s.profile_id=auth.uid();
$$;

create function public.apply_seller(p_city uuid,p_slug text,p_name text,p_about text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result_id uuid;
begin
  if actor is null or not exists(select from public.cities where id=p_city and active)
    or (select count(distinct consent_type) from public.user_consents where user_id=actor
        and document_version='2026-12-13' and consent_type in ('terms','personal_data')) <> 2
  then raise insufficient_privilege; end if;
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
  end if;
  return result_id;
end $$;

create function public.review_seller(p_id uuid,p_decision text,p_comment text)
returns text language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); current_row public.sellers%rowtype;
        new_status public.seller_status; granted boolean := false;
begin
  perform 1 from public.user_roles where user_id=actor and role in ('admin','moderator') for share;
  if not found then raise insufficient_privilege; end if;
  if p_decision is null or p_decision not in ('verify','reject')
    or (p_decision='reject' and nullif(btrim(p_comment),'') is null)
  then raise invalid_parameter_value; end if;
  select * into current_row from public.sellers where id=p_id for update;
  if not found then return 'missing'; end if;
  if current_row.profile_id=actor then raise insufficient_privilege; end if;
  if current_row.status='pending' then
    new_status := case when p_decision='verify' then 'verified' else 'rejected' end;
    update public.sellers set status=new_status, reviewed_by=actor, reviewed_at=now(),
      verified_at=case when new_status='verified' then now() end, moderator_comment=p_comment
      where id=p_id and status='pending';
  elsif current_row.status='verified' and p_decision='verify' then
    -- Historical incomplete decisions can be repaired, without re-reviewing the seller.
    new_status := 'verified';
  else
    return 'already_reviewed';
  end if;
  if new_status='verified' then
    insert into public.user_roles(user_id,role) values(current_row.profile_id,'seller')
    on conflict do nothing;
    granted := found;
    if granted then
      insert into public.audit_logs(user_id,action,resource,metadata)
        values(actor,'role.granted','user:'||current_row.profile_id,jsonb_build_object('role','seller'));
    end if;
  end if;
  if current_row.status='pending' then
    insert into public.audit_logs(user_id,action,resource,metadata)
      values(actor,'seller.verification_reviewed','seller:'||p_id,jsonb_build_object('decision',new_status));
  elsif not granted then return 'already_reviewed';
  end if;
  return new_status::text;
end $$;

revoke all on function public.my_application(), public.apply_seller(uuid,text,text,text),
  public.review_seller(uuid,text,text) from public, anon;
grant execute on function public.my_application(), public.apply_seller(uuid,text,text,text),
  public.review_seller(uuid,text,text) to authenticated;
