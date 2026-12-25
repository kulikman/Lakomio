-- 0019_admin_console.sql
-- Admin console: role-guarded RPCs for seller status, roles, phone reveal,
-- support inquiry projection and content moderation, plus a status filter index.

create index if not exists sellers_status_idx on public.sellers (status, applied_at desc);

create function public.admin_find_users(p_query text)
returns table (
  id uuid,
  display_name text,
  masked_phone text,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  q text := btrim(coalesce(p_query, ''));
  digits text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  if not exists (
    select from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then
    raise insufficient_privilege;
  end if;
  if q = '' then return; end if;
  return query
  select au.id, pr.display_name,
    case when au.phone is null or char_length(au.phone) < 6 then null
      else left(au.phone, 2) || ' ••• ••• ' ||
        substr(au.phone, char_length(au.phone) - 3, 2) || ' ' || right(au.phone, 2)
    end,
    au.created_at
  from auth.users au
  left join public.profiles pr on pr.id = au.id
  where au.id::text = lower(q)
    or (pr.display_name is not null and pr.display_name ilike '%' || q || '%')
    or (
      au.phone is not null
      and (
        au.phone = q
        or (char_length(digits) >= 4
          and regexp_replace(au.phone, '[^0-9]', '', 'g') like '%' || digits || '%')
      )
    )
  order by au.created_at desc
  limit 20;
end;
$$;

create function public.admin_user_card(p_user uuid)
returns table (
  id uuid,
  display_name text,
  masked_phone text,
  avatar_url text,
  city_name text,
  created_at timestamptz,
  seller_id uuid,
  seller_status public.seller_status,
  seller_slug text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then
    raise insufficient_privilege;
  end if;
  return query
  select au.id, pr.display_name,
    case when au.phone is null or char_length(au.phone) < 6 then null
      else left(au.phone, 2) || ' ••• ••• ' ||
        substr(au.phone, char_length(au.phone) - 3, 2) || ' ' || right(au.phone, 2)
    end,
    pr.avatar_url, c.name, au.created_at, s.id, s.status, s.slug
  from auth.users au
  left join public.profiles pr on pr.id = au.id
  left join public.cities c on c.id = pr.city_id
  left join public.sellers s on s.profile_id = au.id
  where au.id = p_user;
end;
$$;

create function public.admin_reveal_phone(p_user uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  reason text := btrim(coalesce(p_reason, ''));
  phone_value text;
begin
  if not exists (
    select from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then
    raise insufficient_privilege;
  end if;
  if char_length(reason) not between 1 and 1000 then raise invalid_parameter_value; end if;
  select au.phone into phone_value from auth.users au where au.id = p_user;
  if phone_value is null then return null; end if;
  insert into public.audit_logs (user_id, action, resource, metadata)
  values (auth.uid(), 'admin.contact_revealed', 'user:' || p_user, jsonb_build_object('reason', reason));
  return phone_value;
end;
$$;

create function public.admin_reveal_inquiry_phone(p_inquiry uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  reason text := btrim(coalesce(p_reason, ''));
  phone_value text;
begin
  if not exists (
    select from public.user_roles
    where user_id = auth.uid() and role in ('support', 'moderator', 'finance', 'admin')
  ) then
    raise insufficient_privilege;
  end if;
  if char_length(reason) not between 1 and 1000 then raise invalid_parameter_value; end if;
  select i.phone into phone_value from public.inquiries i where i.id = p_inquiry;
  if phone_value is null then return null; end if;
  insert into public.audit_logs (user_id, action, resource, metadata)
  values (auth.uid(), 'admin.contact_revealed', 'inquiry:' || p_inquiry,
    jsonb_build_object('reason', reason));
  return phone_value;
end;
$$;

create function public.admin_inquiry(p_id uuid)
returns table (
  id uuid,
  customer_id uuid,
  seller_id uuid,
  seller_profile_id uuid,
  seller_display_name text,
  seller_slug text,
  brief text,
  event_date date,
  portions integer,
  budget_rub integer,
  stage public.work_status,
  price_kopecks bigint,
  terms text,
  masked_phone text,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select from public.user_roles
    where user_id = auth.uid() and role in ('support', 'moderator', 'finance', 'admin')
  ) then
    raise insufficient_privilege;
  end if;
  return query
  select i.id, i.customer_id, i.seller_id, s.profile_id, s.display_name, s.slug,
    i.brief, i.event_date, i.portions, i.budget_rub, i.stage, i.price_kopecks, i.terms,
    case when i.phone is null or char_length(i.phone) < 6 then null
      else left(i.phone, 2) || ' ••• ••• ' ||
        substr(i.phone, char_length(i.phone) - 3, 2) || ' ' || right(i.phone, 2)
    end,
    i.created_at
  from public.inquiries i
  join public.sellers s on s.id = i.seller_id
  where i.id = p_id;
end;
$$;

create function public.admin_set_seller_status(p_id uuid, p_status public.seller_status, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  reason text := btrim(coalesce(p_reason, ''));
  current_row public.sellers%rowtype;
  audit_action text;
begin
  if not exists (
    select from public.user_roles where user_id = actor and role = 'admin'
  ) then
    raise insufficient_privilege;
  end if;
  if char_length(reason) not between 1 and 1000 or p_status not in ('verified', 'suspended') then
    return 'invalid';
  end if;
  select * into current_row from public.sellers where id = p_id for update;
  if not found then return 'missing'; end if;
  if current_row.status = p_status then return 'ok'; end if;

  if p_status = 'suspended' and current_row.status = 'verified' then
    audit_action := 'seller.suspended';
  elsif p_status = 'verified' and current_row.status = 'suspended' then
    if not exists (select from public.cities where id = current_row.city_id and active)
      or not exists (
        select from public.user_roles where user_id = current_row.profile_id and role = 'seller'
      )
    then
      return 'invalid';
    end if;
    audit_action := 'seller.restored';
  else
    return 'transition';
  end if;

  update public.sellers set status = p_status where id = p_id;
  insert into public.audit_logs (user_id, action, resource, metadata)
  values (actor, audit_action, 'seller:' || p_id, jsonb_build_object('reason', reason));
  return 'ok';
end;
$$;

create function public.admin_set_role(p_user uuid, p_role public.app_role, p_action text, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  reason text := btrim(coalesce(p_reason, ''));
begin
  if not exists (
    select from public.user_roles where user_id = actor and role = 'admin'
  ) then
    raise insufficient_privilege;
  end if;
  if p_action not in ('grant', 'revoke')
    or char_length(reason) not between 1 and 1000
  then
    return 'invalid';
  end if;
  if p_user = actor then return 'self'; end if;
  if not exists (select from auth.users where id = p_user) then return 'missing'; end if;

  if p_action = 'grant' then
    if exists (select from public.user_roles where user_id = p_user and role = p_role) then
      return 'ok';
    end if;
    insert into public.user_roles (user_id, role) values (p_user, p_role);
    insert into public.audit_logs (user_id, action, resource, metadata)
    values (actor, 'role.granted', 'user:' || p_user,
      jsonb_build_object('role', p_role, 'reason', reason));
  else
    if not exists (select from public.user_roles where user_id = p_user and role = p_role) then
      return 'ok';
    end if;
    if p_role = 'admin'
      and (select count(*) from public.user_roles where role = 'admin') <= 1
    then
      return 'last_admin';
    end if;
    delete from public.user_roles where user_id = p_user and role = p_role;
    insert into public.audit_logs (user_id, action, resource, metadata)
    values (actor, 'role.revoked', 'user:' || p_user,
      jsonb_build_object('role', p_role, 'reason', reason));
  end if;
  return 'ok';
end;
$$;

create function public.admin_moderate_product(p_id uuid, p_action text, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  reason text := btrim(coalesce(p_reason, ''));
  current_status public.product_status;
begin
  if not exists (
    select from public.user_roles where user_id = actor and role in ('moderator', 'admin')
  ) then
    raise insufficient_privilege;
  end if;
  if char_length(reason) not between 1 and 1000 or p_action not in ('hide', 'draft') then
    return 'invalid';
  end if;
  select status into current_status from public.products where id = p_id for update;
  if not found then return 'missing'; end if;

  if p_action = 'hide' then
    if current_status <> 'published' then return 'transition'; end if;
    update public.products set status = 'archived', published_at = null where id = p_id;
  else
    if current_status not in ('published', 'archived') then return 'transition'; end if;
    update public.products set status = 'draft', published_at = null where id = p_id;
  end if;
  insert into public.audit_logs (user_id, action, resource, metadata)
  values (actor, 'product.moderated', 'product:' || p_id,
    jsonb_build_object('action', p_action, 'reason', reason));
  return 'ok';
end;
$$;

revoke all on function public.admin_find_users(text) from public, anon;
revoke all on function public.admin_user_card(uuid) from public, anon;
revoke all on function public.admin_reveal_phone(uuid, text) from public, anon;
revoke all on function public.admin_reveal_inquiry_phone(uuid, text) from public, anon;
revoke all on function public.admin_inquiry(uuid) from public, anon;
revoke all on function public.admin_set_seller_status(uuid, public.seller_status, text) from public, anon;
revoke all on function public.admin_set_role(uuid, public.app_role, text, text) from public, anon;
revoke all on function public.admin_moderate_product(uuid, text, text) from public, anon;

grant execute on function public.admin_find_users(text) to authenticated;
grant execute on function public.admin_user_card(uuid) to authenticated;
grant execute on function public.admin_reveal_phone(uuid, text) to authenticated;
grant execute on function public.admin_reveal_inquiry_phone(uuid, text) to authenticated;
grant execute on function public.admin_inquiry(uuid) to authenticated;
grant execute on function public.admin_set_seller_status(uuid, public.seller_status, text) to authenticated;
grant execute on function public.admin_set_role(uuid, public.app_role, text, text) to authenticated;
grant execute on function public.admin_moderate_product(uuid, text, text) to authenticated;
