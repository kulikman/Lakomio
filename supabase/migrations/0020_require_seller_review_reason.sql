create or replace function public.review_seller(p_id uuid,p_decision text,p_comment text)
returns text language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); current_row public.sellers%rowtype;
        new_status public.seller_status; granted boolean := false;
begin
  perform 1 from public.user_roles where user_id=actor and role in ('admin','moderator') for share;
  if not found then raise insufficient_privilege; end if;
  if p_decision is null or p_decision not in ('verify','reject')
    -- Match the form's trim() whitespace, including pasted nonbreaking spaces.
    or p_comment is null
    or p_comment collate "C" !~ U&'[^\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]'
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
