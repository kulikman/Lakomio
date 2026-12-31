-- Share the existing workshop access rules with direct RLS-protected reads.
create function private.current_workshop_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select public.workshop_id(auth.uid());
$$;

revoke all on function private.current_workshop_id() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.current_workshop_id() to authenticated;

alter policy "Verified seller reads own inbox" on public.inquiries
  using (seller_id = (select private.current_workshop_id()));

alter policy "Own limits" on public.day_limits
  using (seller_id = (select private.current_workshop_id()));
