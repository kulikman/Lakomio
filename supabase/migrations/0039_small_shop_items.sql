-- Small pastries use the same validated snapshot and permissions as other shop variants.
-- Keep 0038 immutable; only lower the integral weight floor from 50 g to 1 g.
create or replace function private.valid_shop_option(d jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare key text; n numeric;
begin
 if d is null or not (d ?& array['filling','weight','portions','price','composition','allergens','nutrition']) or jsonb_typeof(d)<>'object' or jsonb_typeof(d->'filling')<>'string'
 or length(btrim(d->>'filling')) not between 1 and 80
 or jsonb_typeof(d->'composition')<>'string' or length(btrim(d->>'composition')) not between 1 and 3000
 or jsonb_typeof(d->'allergens')<>'string' or length(d->>'allergens')>1000 then return false; end if;
 foreach key in array array['weight','portions','price'] loop
  if jsonb_typeof(d->key)<>'number' then return false; end if;
  n:=(d->>key)::numeric;
  if n<>trunc(n) or n<1 or n>(case key when 'weight' then 100000 when 'portions' then 1000 else 1000000000 end) then return false; end if;
 end loop;
 if d->'nutrition'='null'::jsonb then return true; end if;
 if jsonb_typeof(d->'nutrition')<>'object' then return false; end if;
 foreach key in array array['kcal','protein','fat','carbs'] loop
  if jsonb_typeof(d#>array['nutrition',key])<>'number' then return false; end if;
  n:=(d#>>array['nutrition',key])::numeric;
  if n<0 or n>(case when key='kcal' then 1000 else 100 end) then return false; end if;
 end loop;
 return d ?& array['filling','weight','portions','price','composition','allergens','nutrition'];
exception when others then return false;
end $$;
revoke all on function private.valid_shop_option(jsonb) from public,anon,authenticated;
