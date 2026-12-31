-- One logical clock orders receipts, counts and usage under the existing workshop lock.
create sequence private.material_sequence;
revoke all on sequence private.material_sequence from public,anon,authenticated,service_role;
alter table public.purchase_revisions add column stock_sequence bigint;
alter table public.purchase_revisions alter column stock_sequence set default nextval('private.material_sequence');

create table public.material_movements (
 id bigint primary key default nextval('private.material_sequence'),
 seller_id uuid not null references public.sellers on delete cascade,
 inquiry_id uuid, submission_id uuid not null, actor uuid references auth.users on delete set null,
 recorded_at timestamptz not null default clock_timestamp(),
 kind text not null check(kind in ('ingredient','packaging')), name text not null check(char_length(name) between 1 and 100),
 material_key text generated always as (private.material_key(name)) stored,
 base_unit text not null check(base_unit in ('g','ml','pc') and (kind='ingredient' or base_unit='pc')),
 before100 text not null, after100 text not null, used100 text not null, loss100 text not null,
 reason text not null, check(before100 ~ '^[0-9]+$' and after100 ~ '^[0-9]+$' and used100 ~ '^[0-9]+$' and loss100 ~ '^[0-9]+$'),
 check((inquiry_id is null and used100='0' and loss100='0' and char_length(reason) between 1 and 300)
   or (inquiry_id is not null and reason='' and before100::numeric=after100::numeric+used100::numeric+loss100::numeric)),
 check(base_unit<>'pc' or (mod(after100::numeric,100)=0 and mod(used100::numeric,100)=0 and mod(loss100::numeric,100)=0)),
 foreign key(seller_id,inquiry_id) references public.inquiries(seller_id,id) on delete cascade,
 unique(seller_id,submission_id,kind,material_key,base_unit), unique(seller_id,inquiry_id,kind,material_key,base_unit)
);
create unique index stocktake_token on public.material_movements(seller_id,submission_id) where inquiry_id is null;
create index material_history_recent on public.material_movements(seller_id,id desc);
alter table public.material_movements enable row level security;
revoke all on public.material_movements from public,anon,authenticated,service_role;
grant select on public.material_movements to authenticated;
create policy "Own material movements" on public.material_movements for select to authenticated using(seller_id=private.current_workshop_id());

-- A physical count supersedes older quantities. Correcting a receipt from before that count
-- may change its purchase price, but cannot undo the measurement on the shelf.
create or replace function private.material_stock(p_shop uuid)
returns table(kind text,name text,base_unit text,quantity100 text,unit_kopecks bigint)
language sql stable set search_path='' as $$
 with latest as (
  select distinct on (r.receipt_id) r.receipt_id,r.kind,r.name,r.amount_kopecks,r.quantity100,
   case r.pack_unit when 'kg' then 'g' when 'l' then 'ml' else r.pack_unit end as unit
  from public.purchase_revisions r where r.seller_id=p_shop order by r.receipt_id,r.version desc
 ), entries as (
  select l.kind,l.name,l.unit,coalesce(first.stock_sequence,0) as seq,'receipt' as op,l.quantity100::numeric as qty,l.amount_kopecks as amount
  from latest l join public.purchase_revisions first on first.seller_id=p_shop and first.receipt_id=l.receipt_id and first.version=1
  union all
  select m.kind,m.name,m.base_unit,m.id,case when m.inquiry_id is null then 'count' else 'use' end,
   case when m.inquiry_id is null then m.after100::numeric else -m.used100::numeric-m.loss100::numeric end,null
  from public.material_movements m where m.seller_id=p_shop and (m.inquiry_id is null or m.used100<>'0' or m.loss100<>'0')
 ), timeline as (
  select e.*,private.material_key(e.name) as key,
   max(seq) filter(where op='count') over(partition by kind,private.material_key(name),unit) as last_count from entries e
 )
 select t.kind,coalesce(min(t.name) filter(where t.op='receipt'),min(t.name) filter(where t.op='count'),min(t.name)),
  t.unit,greatest(0,sum(t.qty) filter(where seq>=coalesce(last_count,0)))::text,
  round(sum(t.amount)*case when t.unit='pc' then 100 else 100000 end / nullif(sum(t.qty) filter(where op='receipt'),0))::bigint
 from timeline t group by t.kind,t.key,t.unit
$$;

create function public.count_material(p_token uuid,p_kind text,p_name text,p_unit text,p_before text,p_actual text,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=private.current_workshop_id(); actual_before text; old public.material_movements;
begin
 perform 1 from public.sellers where id=shop for update;
 if not found then return 'missing'; end if;
 p_name:=regexp_replace(private.crm_trim(p_name),'[[:space:]]+',' ','g'); p_reason:=private.crm_trim(p_reason);
 if p_token is null or p_kind is null or p_kind not in ('ingredient','packaging') or p_name is null or char_length(p_name) not between 1 and 100
  or p_unit is null or p_unit not in ('g','ml','pc') or (p_kind='packaging' and p_unit<>'pc')
  or p_reason is null or char_length(p_reason) not between 1 and 300 or p_actual is null or p_actual !~ '^(0|[1-9][0-9]{0,18})$'
  or (p_before is not null and p_before !~ '^(0|[1-9][0-9]{0,39})$') then return 'invalid'; end if;
 if p_actual::numeric>9223372036854775807 or (p_unit='pc' and mod(p_actual::numeric,100)<>0) then return 'invalid'; end if;
 select * into old from public.material_movements where seller_id=shop and submission_id=p_token limit 1;
 if found then
  if old.inquiry_id is null and row(old.kind,old.material_key,old.base_unit,old.before100,old.after100,old.reason)
   is not distinct from row(p_kind,private.material_key(p_name),p_unit,coalesce(p_before,'0'),p_actual,p_reason) then return 'ok'; end if;
  return 'invalid';
 end if;
 select s.quantity100 into actual_before from private.material_stock(shop) s
 where s.kind=p_kind and private.material_key(s.name)=private.material_key(p_name) and s.base_unit=p_unit;
 if p_before is distinct from actual_before then return 'stale'; end if;
 insert into public.material_movements(seller_id,submission_id,actor,kind,name,base_unit,before100,after100,used100,loss100,reason)
 values(shop,p_token,auth.uid(),p_kind,p_name,p_unit,coalesce(actual_before,'0'),p_actual,'0','0',p_reason);
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'stock.counted','stock:'||p_token);
 return 'ok';
end $$;
revoke all on function public.count_material(uuid,text,text,text,text,text,text) from public,anon,service_role;
grant execute on function public.count_material(uuid,text,text,text,text,text,text) to authenticated;

-- Keep the original reservation visible in history; posted orders no longer hold stock.
create or replace function private.material_needs(p_shop uuid,p_order uuid)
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
  select f.kind,f.material_key,sum(f.quantity100) filter(where not exists(select from public.material_movements m
    where m.seller_id=p_shop and m.inquiry_id=f.inquiry_id)) as used,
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
create function public.use_order_materials(p_token uuid,p_order uuid,p_lines jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=private.current_workshop_id(); item public.inquiries; plan jsonb; n integer;
begin
 perform 1 from public.sellers where id=shop for update;
 if not found then return 'missing'; end if;
 select * into item from public.inquiries where seller_id=shop and id=p_order for update;
 if not found then return 'missing'; end if;
 if p_token is null or p_lines is null or jsonb_typeof(p_lines)<>'array' then return 'invalid'; end if;
 n:=jsonb_array_length(p_lines);
 if n not between 1 and 60 or octet_length(p_lines::text)>40000 then return 'invalid'; end if;
 if exists(select from jsonb_array_elements(p_lines) x where jsonb_typeof(x)<>'object'
    or not (x ?& array['name','kind','used100','loss100']) or (x-array['name','kind','used100','loss100'])<>'{}'::jsonb
    or jsonb_typeof(x->'name')<>'string' or jsonb_typeof(x->'kind')<>'string' or jsonb_typeof(x->'used100')<>'string' or jsonb_typeof(x->'loss100')<>'string'
    or (x->>'kind') not in ('ingredient','packaging') or length(x->>'name') not between 1 and 100
    or (x->>'used100') !~ '^(0|[1-9][0-9]{0,18})$' or (x->>'loss100') !~ '^(0|[1-9][0-9]{0,18})$') then return 'invalid'; end if;
 if exists(select from jsonb_array_elements(p_lines) x where (x->>'used100')::numeric+(x->>'loss100')::numeric>9223372036854775807
    or (x->>'kind'='packaging' and (mod((x->>'used100')::numeric,100)<>0 or mod((x->>'loss100')::numeric,100)<>0))) then return 'invalid'; end if;
 if (select count(distinct (x->>'kind',private.material_key(x->>'name'))) from jsonb_array_elements(p_lines) x)<>n then return 'invalid'; end if;
 if exists(select from public.material_movements where seller_id=shop and submission_id=p_token) then
  if (select count(*) from public.material_movements m join jsonb_to_recordset(p_lines) x(kind text,name text,used100 text,loss100 text)
    on (m.kind,m.material_key,m.used100,m.loss100)=(x.kind,private.material_key(x.name),x.used100,x.loss100)
    where m.seller_id=shop and m.inquiry_id=p_order and m.submission_id=p_token)=n
    and (select count(*) from public.material_movements where seller_id=shop and submission_id=p_token)=n then return 'ok'; end if;
  return 'invalid';
 end if;
 if exists(select from public.material_movements where seller_id=shop and inquiry_id=p_order) then return 'posted'; end if;
 if item.calculation_id is null or not (item.stage in ('in_production','ready','completed') or (item.stage='cancelled' and exists(
   select from public.order_events e where e.inquiry_id=p_order and e.stage='in_production'))) then return 'status'; end if;
 -- A recount can reveal that physical stock is lower than a frozen reservation.
 -- Both the physical quantity and the commitments to other orders cap this write.
 with others as (
  select f.kind,f.material_key,sum(f.quantity100) as held from private.production_materials f
  where f.seller_id=shop and f.inquiry_id<>p_order and not exists(select from public.material_movements m where m.seller_id=shop and m.inquiry_id=f.inquiry_id)
  group by f.kind,f.material_key
 )
 select jsonb_agg(jsonb_build_object('name',need.name,'kind',need.kind,'unit',need.base_unit,'used100',x.used100,'loss100',x.loss100,
    'before100',coalesce(s.quantity100,'0'),'capacity',greatest(0,least(need.free100::numeric+need.held100::numeric,coalesce(s.quantity100::numeric,0)-coalesce(o.held,0))))) into plan
 from private.material_needs(shop,p_order) need
 left join jsonb_to_recordset(p_lines) x(kind text,name text,used100 text,loss100 text) on x.kind=need.kind and private.material_key(x.name)=private.material_key(need.name)
 left join private.material_stock(shop) s on s.kind=need.kind and private.material_key(s.name)=private.material_key(need.name) and s.base_unit=need.base_unit
 left join others o on o.kind=need.kind and o.material_key=private.material_key(need.name);
 if plan is null or jsonb_array_length(plan)<>n or exists(select from jsonb_array_elements(plan) x where x->>'used100' is null) then return 'invalid'; end if;
 if exists(select from jsonb_array_elements(plan) x where (x->>'used100')::numeric+(x->>'loss100')::numeric>(x->>'capacity')::numeric) then return 'shortage'; end if;
 insert into public.material_movements(seller_id,inquiry_id,submission_id,actor,kind,name,base_unit,before100,after100,used100,loss100,reason)
 select shop,p_order,p_token,auth.uid(),x.kind,x.name,x.unit,x.before100,(x.before100::numeric-x.used100::numeric-x.loss100::numeric)::text,x.used100,x.loss100,''
 from jsonb_to_recordset(plan) x(kind text,name text,unit text,before100 text,used100 text,loss100 text);
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'stock.used','inquiry:'||p_order);
 return 'ok';
end $$;
revoke all on function public.use_order_materials(uuid,uuid,jsonb) from public,anon,service_role;
grant execute on function public.use_order_materials(uuid,uuid,jsonb) to authenticated;
