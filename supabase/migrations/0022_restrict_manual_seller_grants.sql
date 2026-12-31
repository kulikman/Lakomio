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
  if p_action not in ('grant', 'revoke')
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
