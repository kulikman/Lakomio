-- Match the server action String.trim() whitespace, including Unicode spaces.

create or replace function public.admin_set_role(p_user uuid, p_role public.app_role, p_action text, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  reason text := btrim(coalesce(p_reason, ''), U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
begin
  -- Serialize role changes before reading permissions or counting administrators.
  perform 1 from public.user_roles where role = 'admin' order by user_id for update;
  if not exists (
    select from public.user_roles where user_id = actor and role = 'admin'
  ) then
    raise insufficient_privilege;
  end if;
  if p_action is null or p_action not in ('grant', 'revoke')
    or char_length(reason) not between 1 and 1000
  then
    return 'invalid';
  end if;
  if p_user = actor then return 'self'; end if;
  if not exists (select from auth.users where id = p_user) then return 'missing'; end if;

  if p_role = 'seller' and p_action = 'grant' then return 'verification_required'; end if;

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

create or replace function public.admin_set_seller_status(p_id uuid, p_status public.seller_status, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  reason text := btrim(coalesce(p_reason, ''), U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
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

create or replace function public.admin_moderate_product(p_id uuid, p_action text, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  reason text := btrim(coalesce(p_reason, ''), U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  current_status public.product_status;
begin
  if not exists (
    select from public.user_roles where user_id = actor and role in ('moderator', 'admin')
  ) then
    raise insufficient_privilege;
  end if;
  if p_action is null or char_length(reason) not between 1 and 1000 or p_action not in ('hide', 'draft') then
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

create or replace function public.admin_reveal_phone(p_user uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  reason text := btrim(coalesce(p_reason, ''), U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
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

create or replace function public.admin_reveal_inquiry_phone(p_inquiry uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  reason text := btrim(coalesce(p_reason, ''), U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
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
