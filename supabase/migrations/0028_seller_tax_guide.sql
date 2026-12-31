-- Private guidance only. The answer has no effect on roles, publication or moderation.
create table public.seller_tax_guides (
  owner_id uuid primary key references public.sellers(profile_id) on delete cascade,
  tax_status text not null check (tax_status in ('none','npd','ip_npd','ip_other','ip_unknown','other')),
  step text not null default 'intro' check (step in
    ('intro','later','check','clarify','choose','fns','bank','wait_fns','wait_bank')),
  check (tax_status='none' or step='intro')
);
alter table public.seller_tax_guides enable row level security;
revoke all on public.seller_tax_guides from public, anon, authenticated;
grant select on public.seller_tax_guides to authenticated;
create policy "Owners read their tax guide" on public.seller_tax_guides
  for select to authenticated using (owner_id=(select auth.uid()));

-- Older clients can still submit without a tax declaration.
create function public.apply_seller_with_status(
  p_city uuid, p_slug text, p_name text, p_about text, p_terms_version text, p_tax_status text
) returns uuid language plpgsql security definer set search_path='' as $$
declare shop uuid;
begin
  shop := public.apply_seller(p_city,p_slug,p_name,p_about,p_terms_version);
  if shop is not null then
    insert into public.seller_tax_guides as g(owner_id,tax_status)
    values(auth.uid(),p_tax_status)
    on conflict(owner_id) do update set tax_status=excluded.tax_status, step='intro'
      where g.tax_status is distinct from excluded.tax_status;
  end if;
  return shop;
end $$;

-- Compare the last displayed state so a stale tab cannot replace a newer answer.
create function public.save_seller_tax_guide(
  p_old_status text, p_old_step text, p_status text, p_step text
) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if not exists(select from public.sellers where profile_id=actor and status in ('pending','verified')) then
    return false;
  end if;
  if p_old_status is null and p_old_step is null then
    insert into public.seller_tax_guides(owner_id,tax_status,step) values(actor,p_status,p_step)
      on conflict do nothing;
  else
    update public.seller_tax_guides set tax_status=p_status,step=p_step
      where owner_id=actor and tax_status=p_old_status and step=p_old_step;
  end if;
  return found;
end $$;

revoke all on function public.apply_seller_with_status(uuid,text,text,text,text,text),
  public.save_seller_tax_guide(text,text,text,text) from public, anon;
grant execute on function public.apply_seller_with_status(uuid,text,text,text,text,text),
  public.save_seller_tax_guide(text,text,text,text) to authenticated;
