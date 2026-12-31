-- A single database snapshot covers reservations, shelf counts and corrected purchases.
create function public.shopping_plan(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
with workshop as (
  select private.current_workshop_id() as id
), active as (
  select i.id, i.event_date as day, i.brief, i.stage, i.calculation_id,
         i.event_date between p_from and p_to as selected
  from public.inquiries i
  where i.seller_id = (select id from workshop)
    and (i.stage = 'confirmed' or (i.stage = 'in_production' and i.event_date between p_from and p_to))
    and not exists (select from public.material_movements m
                    where m.seller_id = i.seller_id and m.inquiry_id = i.id)
), needs as (
  select a.id, a.day, a.selected, a.stage, priority.seq, line.kind, private.material_key(line.name) as key,
         min(private.crm_trim(line.name)) as name, sum(line.qty) as qty
  from active a
  join public.order_calculations c on c.id = a.calculation_id and c.inquiry_id = a.id
  left join lateral (
    select min(e.id) as seq from public.order_events e
    where e.inquiry_id = a.id and e.stage = 'confirmed' and e.before_stage <> 'confirmed'
  ) priority on true
  cross join lateral (
    select 'ingredient' as kind, x->>'name' as name, (x->>'grams')::bigint as qty
    from jsonb_array_elements(c.snapshot#>'{result,lines}') x
    union all
    select 'packaging', x->>'name', (x->>'pieces')::bigint * 100
    from jsonb_array_elements(c.snapshot#>'{input,packagingLines}') x
  ) line
  where exists (select from active where selected)
  group by a.id, a.day, a.selected, a.stage, priority.seq, line.kind, private.material_key(line.name)
  having sum(line.qty) > 0
), queue as (
  select n.*, sum(qty) filter (where stage = 'confirmed') over (
    partition by kind,key order by seq nulls first,id rows unbounded preceding
  ) as queue_end, sum(qty) filter (where stage = 'confirmed') over (partition by kind,key) as queued
  from needs n
), frozen as (
  select f.*, sum(f.quantity100) over (partition by f.kind,f.material_key) as total
  from private.production_materials f
  where f.seller_id = (select id from workshop)
    and not exists (select from public.material_movements m
                    where m.seller_id = f.seller_id and m.inquiry_id = f.inquiry_id)
), stock as (
  select s.*, private.material_key(s.name) as key from private.material_stock((select id from workshop)) s
), coverage as (
  select q.*, s.quantity100 as stock100, s.name as stock_name, coalesce(f.total,0) as frozen_total,
         case when q.stage = 'confirmed' then
           greatest(0, least(q.qty, coalesce(s.quantity100::numeric,0) - coalesce(f.total,0) - q.queue_end + q.qty))
         else coalesce(own.quantity100,0) end as held
  from queue q
  left join stock s on (s.kind,s.key) = (q.kind,q.key)
                    and s.base_unit = case q.kind when 'ingredient' then 'g' else 'pc' end
  left join (select distinct kind,material_key,total from frozen) f on (f.kind,f.material_key) = (q.kind,q.key)
  left join frozen own on (own.inquiry_id,own.kind,own.material_key) = (q.id,q.kind,q.key)
  where q.selected
), daily as (
  select kind,key,day, coalesce(min(stock_name),min(name)) as name,
         max(stock100) as stock100, max(frozen_total) as frozen_total, coalesce(max(queued),0) as queued,
         sum(qty) as wanted, sum(held) as held, jsonb_agg(id order by id) as orders,
         max(queue_end) filter (where stage = 'confirmed') as required_queue,
         sum(greatest(0,qty-held)) filter (where stage = 'in_production') as extra_for_kitchen
  from coverage group by kind,key,day
), deadlines as (
  -- A delivery tops up older confirmations first, even outside the selected dates.
  -- Kitchen orders can use their frozen share; extra quantities require free stock.
  select d.*, max(required_queue) over timeline as queue_to_cover,
         sum(extra_for_kitchen) over timeline as kitchen_extra, sum(wanted) over timeline as period_demand
  from daily d window timeline as (partition by kind,key order by day rows unbounded preceding)
), targets as (
  select d.*, frozen_total + case when kitchen_extra > 0 then queued + kitchen_extra
                                  else coalesce(queue_to_cover,0) end as required_stock
  from deadlines d
), items as (
  select kind,key,min(name) as name, max(stock100) as stock100, min(day) as first_day,
         min(day) filter (where required_stock > coalesce(stock100::numeric,0)) as first_purchase,
         case kind when 'ingredient' then 'g' else 'pc' end as unit,
         jsonb_agg(jsonb_build_object('day',day,'need100',wanted::text,'held100',held::text,'orders',orders,
           'short100',greatest(0,required_stock - coalesce(stock100::numeric,0))::text,
           'other100',greatest(0,required_stock - period_demand)::text
         ) order by day) as days
  from targets group by kind,key
), receipts as (
  -- Resolve corrections before matching a receipt to a material or a pack size.
  select distinct on (r.receipt_id) r.receipt_id,r.name,r.kind,r.bought_on,r.recorded_at,
         r.pack_unit,r.pack_size100,r.packs,r.amount_kopecks,r.supplier
  from public.purchase_revisions r where r.seller_id = (select id from workshop)
  order by r.receipt_id,r.version desc
), packs as (
  select distinct on (kind,private.material_key(name),unit) kind,private.material_key(name) as key,unit,
         jsonb_build_object('receipt_id',receipt_id,'bought_on',bought_on,'pack_unit',pack_unit,
           'pack_size100',pack_size100,'packs',packs,'amount_kopecks',amount_kopecks,'supplier',supplier) as pack
  from receipts cross join lateral (
    select case pack_unit when 'kg' then 'g' when 'l' then 'ml' else pack_unit end as unit
  ) measure
  order by kind,private.material_key(name),unit,bought_on desc,recorded_at desc,receipt_id desc
)
select jsonb_build_object(
  'orders',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'day',a.day,'label',a.brief,
            'missing',a.calculation_id is null, 'packaging_unknown',
            coalesce((c.snapshot#>>'{result,packaging}')::numeric,0)>0 and
            coalesce(jsonb_array_length(c.snapshot#>'{input,packagingLines}'),0)=0)
            order by a.day,a.id) from active a left join public.order_calculations c on c.id=a.calculation_id
            where a.selected),'[]'::jsonb),
  'materials',coalesce((select jsonb_agg(jsonb_build_object('kind',i.kind,'name',i.name,'unit',i.unit,
            'stock100',i.stock100,'pack',p.pack,'days',i.days) order by i.first_purchase nulls last,i.first_day,i.name,i.kind)
            from items i left join packs p using(kind,key,unit)),'[]'::jsonb)
)
$$;

revoke all on function public.shopping_plan(date,date) from public,anon,service_role;
grant execute on function public.shopping_plan(date,date) to authenticated;
