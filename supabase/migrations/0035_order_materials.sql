-- A confirmed order claims stock in confirmation order. At the start of production its
-- actual allocation is frozen so later receipts or cancellations cannot give it away.
create function private.material_key(p_name text) returns text
language sql immutable strict set search_path='' as $$
 select lower(regexp_replace(private.crm_trim(p_name),'[[:space:]]+',' ','g') collate pg_catalog."und-x-icu")
$$;
revoke all on function private.material_key(text) from public,anon,authenticated,service_role;

create table private.production_materials (
 seller_id uuid not null, inquiry_id uuid not null, kind text not null check(kind in ('ingredient','packaging')),
 material_key text not null, quantity100 bigint not null check(quantity100>=0),
 primary key(seller_id,inquiry_id,kind,material_key),
 foreign key(seller_id,inquiry_id) references public.inquiries(seller_id,id) on delete cascade
);
alter table private.production_materials enable row level security;
revoke all on private.production_materials from public,anon,authenticated,service_role;
create index inquiries_materials_confirmed on public.inquiries(seller_id,id) where stage='confirmed' and calculation_id is not null;

-- One source for purchase totals used by both the purchase journal and order planning.
create function private.material_stock(p_shop uuid)
returns table(kind text,name text,base_unit text,quantity100 text,unit_kopecks bigint)
language sql stable set search_path='' as $$
 with latest as (
   select distinct on (r.receipt_id) r.kind,r.name,r.amount_kopecks,r.quantity100,
    case r.pack_unit when 'kg' then 'g' when 'l' then 'ml' else r.pack_unit end as unit
   from public.purchase_revisions r where r.seller_id=p_shop order by r.receipt_id,r.version desc
 )
 select l.kind,min(l.name),l.unit,sum(l.quantity100)::text,
  round(sum(l.amount_kopecks)*case when l.unit='pc' then 100 else 100000 end/sum(l.quantity100))::bigint
 from latest l group by l.kind,private.material_key(l.name),l.unit
$$;
revoke all on function private.material_stock(uuid) from public,anon,authenticated,service_role;
create or replace function public.purchase_stock()
returns table(kind text,name text,base_unit text,quantity100 text,unit_kopecks bigint)
language sql stable security definer set search_path='' as $$
 select * from private.material_stock(private.current_workshop_id())
$$;

create function private.material_needs(p_shop uuid,p_order uuid)
returns table(kind text,name text,base_unit text,need100 text,free100 text,held100 text,buy100 text,stock_known boolean,frozen_known boolean)
language sql stable set search_path='' as $$
 with target as (
  select i.id from public.inquiries i where i.seller_id=p_shop and i.id=p_order and i.calculation_id is not null
 ), plans as (
  select i.id,i.stage,c.snapshot,
   (select min(e.id) from public.order_events e where e.inquiry_id=i.id and e.stage='confirmed'
    and e.before_stage<>'confirmed') as priority
  from public.inquiries i join public.order_calculations c on c.id=i.calculation_id and c.inquiry_id=i.id
  where i.seller_id=p_shop and (i.stage='confirmed' or i.id=p_order) and exists(select from target)
 ), needs as (
  select p.id,p.stage,p.priority,parts.kind,private.material_key(parts.name) as key,
   min(private.crm_trim(parts.name)) as name,sum(parts.qty) as qty
  from plans p cross join lateral (
   select 'ingredient' as kind,x->>'name' as name,(x->>'grams')::bigint as qty
    from jsonb_array_elements(p.snapshot#>'{result,lines}') x
   union all select 'packaging',x->>'name',(x->>'pieces')::bigint*100
    from jsonb_array_elements(p.snapshot#>'{input,packagingLines}') x
  ) parts group by p.id,p.stage,p.priority,parts.kind,private.material_key(parts.name)
 ), queue as (
  select n.*,sum(qty) over(partition by kind,key order by priority nulls first,id
   rows between unbounded preceding and 1 preceding) as prior from needs n where stage='confirmed'
 ), live as (
  select q.kind,q.key,sum(q.qty) as wanted,max(q.prior) filter(where q.id=p_order) as ahead
  from queue q group by q.kind,q.key
 ), frozen as (
  select f.kind,f.material_key,sum(f.quantity100) as used,
   sum(f.quantity100) filter(where f.inquiry_id=p_order) as own
  from private.production_materials f where f.seller_id=p_shop group by f.kind,f.material_key
 ), balance as (
  select n.*,case when n.kind='packaging' then 'pc' else 'g' end as unit,
   s.quantity100 is not null as known, greatest(0,coalesce(s.quantity100::numeric,0)-coalesce(f.used,0)) as available,
   coalesce(l.wanted,0) as wanted,coalesce(l.ahead,0) as ahead,coalesce(f.own,0) as frozen_own,f.own is not null as captured
  from needs n left join private.material_stock(p_shop) s on s.kind=n.kind and private.material_key(s.name)=n.key
   and s.base_unit=case when n.kind='packaging' then 'pc' else 'g' end
  left join live l on l.kind=n.kind and l.key=n.key left join frozen f on f.kind=n.kind and f.material_key=n.key
  where n.id=p_order
 ), coverage as (
  select b.*, greatest(0,available-wanted) as free,
   case when stage='confirmed' then greatest(0,least(qty,available-ahead)) else frozen_own end as held from balance b
 )
 select c.kind,c.name,c.unit,c.qty::text,c.free::text,c.held::text,greatest(0,c.qty-c.held-c.free)::text,c.known,c.captured
 from coverage c order by c.kind,c.name
$$;
revoke all on function private.material_needs(uuid,uuid) from public,anon,authenticated,service_role;

create function public.order_material_needs(p_order uuid)
returns table(kind text,name text,base_unit text,need100 text,free100 text,held100 text,buy100 text,stock_known boolean,frozen_known boolean)
language sql stable security definer set search_path='' as $$
 select * from private.material_needs(private.current_workshop_id(),p_order)
$$;
revoke all on function public.order_material_needs(uuid) from public,anon,service_role;
grant execute on function public.order_material_needs(uuid) to authenticated;

-- move_order and record_purchase already serialize changes on the same workshop row.
-- BEFORE keeps this order in its former queue position while capturing its share.
create function private.freeze_order_materials() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into private.production_materials(seller_id,inquiry_id,kind,material_key,quantity100)
  select old.seller_id,old.id,n.kind,private.material_key(n.name),n.held100::bigint
  from private.material_needs(old.seller_id,old.id) n;
 return new;
end $$;
revoke all on function private.freeze_order_materials() from public,anon,authenticated,service_role;
create trigger inquiries_freeze_materials before update of stage on public.inquiries for each row
 when(old.stage='confirmed' and new.stage='in_production' and old.calculation_id is not null)
 execute function private.freeze_order_materials();
