-- 0018_seller_settings.sql
-- Verified sellers can update their public storefront fields without a new application.
-- Business validation lives here; audit is written only when something actually changed.

create function public.update_seller_profile(p_city uuid, p_slug text, p_name text, p_about text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  shop uuid := public.workshop_id(actor);
  current_row public.sellers%rowtype;
  slug_value text := btrim(coalesce(p_slug, ''));
  name_value text := btrim(coalesce(p_name, ''));
  about_value text := nullif(btrim(coalesce(p_about, '')), '');
begin
  if actor is null or shop is null then return 'missing'; end if;
  if p_city is null
    or not exists (select from public.cities where id = p_city and active)
    or char_length(name_value) not between 2 and 80
    or char_length(slug_value) not between 3 and 60
    or slug_value !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or (about_value is not null and char_length(about_value) > 2000)
  then
    return 'invalid';
  end if;

  select * into current_row from public.sellers where id = shop for update;
  if not found or current_row.status <> 'verified' then return 'missing'; end if;
  if current_row.city_id = p_city
    and current_row.slug = slug_value
    and current_row.display_name = name_value
    and current_row.about is not distinct from about_value
  then
    return 'ok';
  end if;

  begin
    update public.sellers
      set city_id = p_city,
          slug = slug_value,
          display_name = name_value,
          about = about_value,
          updated_at = now()
      where id = shop;
  exception when unique_violation then
    return 'slug_taken';
  end;

  insert into public.audit_logs (user_id, action, resource, metadata)
  values (
    actor,
    'seller.profile_updated',
    'seller:' || shop,
    jsonb_build_object(
      'slug_changed', current_row.slug <> slug_value,
      'city_changed', current_row.city_id <> p_city,
      'display_name_changed', current_row.display_name <> name_value,
      'about_changed', current_row.about is distinct from about_value
    )
  );
  return 'ok';
end;
$$;

revoke all on function public.update_seller_profile(uuid, text, text, text) from public, anon;
grant execute on function public.update_seller_profile(uuid, text, text, text) to authenticated;
