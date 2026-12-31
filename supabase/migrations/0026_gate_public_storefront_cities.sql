alter policy "Verified sellers are public" on public.sellers
  using (
    status = 'verified'
    and exists (select from public.cities c where c.id = city_id and c.active)
  );

-- Owners can read their own seller row, so products also check the city directly.
alter policy "Published products of verified sellers are public" on public.products
  using (
    status = 'published'
    and exists (
      select from public.sellers s
      join public.cities c on c.id = s.city_id and c.active
      where s.id = seller_id and s.status = 'verified'
    )
  );
