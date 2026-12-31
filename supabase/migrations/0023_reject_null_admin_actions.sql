-- Reject missing actions before role or product mutations.
create or replace function public.admin_set_role(p_user uuid, p_role public.app_role, p_action text, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  reason text := btrim(coalesce(p_reason, ''));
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

create or replace function public.admin_moderate_product(p_id uuid, p_action text, p_reason text)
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
