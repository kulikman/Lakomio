-- Keep quantities, prices and instructions out of the public projection.
create table public.private_recipes(
 product_id uuid primary key references public.products on delete cascade,
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=200000),
 confirmed boolean not null
);
create table public.product_labels(
 product_id uuid primary key references public.products on delete cascade,
 composition text not null check(char_length(btrim(composition)) between 1 and 5000),
 allergens text not null check(char_length(allergens)<=2000),
 nutrition jsonb check(nutrition is null or (
   jsonb_typeof(nutrition)='object' and nutrition ?& array['kcal','protein','fat','carbs']
   and nutrition-array['kcal','protein','fat','carbs']='{}'::jsonb
   and jsonb_typeof(nutrition->'kcal')='number' and jsonb_typeof(nutrition->'protein')='number'
   and jsonb_typeof(nutrition->'fat')='number' and jsonb_typeof(nutrition->'carbs')='number'))
);
alter table public.private_recipes enable row level security;
alter table public.product_labels enable row level security;
revoke all on public.private_recipes,public.product_labels from public,anon,authenticated;
grant select on public.product_labels to anon,authenticated;
create policy "Only published labels" on public.product_labels for select to anon,authenticated
 using(exists(select from public.products p where p.id=product_id and p.status='published'));

create function public.my_recipe(p_item uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select r.data||jsonb_build_object('confirmed',r.confirmed)
 from public.private_recipes r join public.products p on p.id=r.product_id
 where p.id=p_item and p.seller_id=public.workshop_id(auth.uid());
$$;
revoke all on function public.my_recipe(uuid) from public,anon;
grant execute on function public.my_recipe(uuid) to authenticated;

-- Called after server validation and deterministic computation from the private payload.
create function public.save_recipe(p_actor uuid,p_item uuid,p_data jsonb,p_composition text,p_allergens text,p_nutrition jsonb,p_confirm boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.products where id=p_item and seller_id=public.workshop_id(p_actor) and status='draft' for update;
 if not found then return false; end if;
 insert into public.private_recipes as r(product_id,data,confirmed) values(p_item,p_data,p_confirm)
 on conflict(product_id) do update set data=excluded.data,confirmed=excluded.confirmed
 where (r.data,r.confirmed) is distinct from (excluded.data,excluded.confirmed);
 if not found then return true; end if;
 if p_confirm then
   insert into public.product_labels(product_id,composition,allergens,nutrition)
   values(p_item,p_composition,p_allergens,p_nutrition)
   on conflict(product_id) do update set composition=excluded.composition,allergens=excluded.allergens,nutrition=excluded.nutrition;
 else
   delete from public.product_labels where product_id=p_item;
 end if;
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(p_actor,'recipe.saved','product:'||p_item,jsonb_build_object('confirmed',p_confirm));
 return true;
end $$;
revoke all on function public.save_recipe(uuid,uuid,jsonb,text,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.save_recipe(uuid,uuid,jsonb,text,text,jsonb,boolean) to service_role;

create policy "Recipe available through owner functions only" on public.private_recipes for select to anon,authenticated using(false);
