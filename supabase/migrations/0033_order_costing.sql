-- Private, immutable quote snapshots. Browser writes are never permitted.
alter table public.inquiries add constraint inquiries_cost_owner unique(seller_id,id);
create table public.order_calculations(
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references public.sellers on delete cascade,
 inquiry_id uuid not null,
 product_id uuid references public.products on delete set null,
 actor uuid references auth.users on delete set null,
 submission_id uuid not null,
 work_version integer not null check(work_version>0),
 recipe jsonb not null check(jsonb_typeof(recipe)='object' and octet_length(recipe::text)<=200000),
 input jsonb not null check(jsonb_typeof(input)='object' and octet_length(input::text)<=5000),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=300000),
 note text not null check(char_length(btrim(note)) between 3 and 500),
 minimum_kopecks bigint not null check(minimum_kopecks between 1 and 1000000000),
 price_kopecks bigint not null check(price_kopecks between minimum_kopecks and 1000000000),
 created_at timestamptz not null default now(),
 unique(seller_id,submission_id), unique(inquiry_id,id),
 foreign key(seller_id,inquiry_id) references public.inquiries(seller_id,id) on delete cascade,
 check(snapshot->'input'=input and snapshot->'recipe'=recipe
  and (snapshot->'result'->>'minimum')::bigint=minimum_kopecks
  and (snapshot->'result'->>'price')::bigint=price_kopecks)
);
alter table public.order_calculations enable row level security;
revoke all on public.order_calculations from public,anon,authenticated,service_role;
grant select on public.order_calculations to authenticated;
create policy "Own order calculations" on public.order_calculations for select to authenticated
 using(seller_id=private.current_workshop_id());
alter table public.inquiries add column calculation_id uuid,
 add constraint inquiries_calculation_fk foreign key(id,calculation_id) references public.order_calculations(inquiry_id,id);
alter table public.order_events add column calculation_id uuid,
 add constraint order_events_calculation_fk foreign key(inquiry_id,calculation_id) references public.order_calculations(inquiry_id,id);

create or replace function private.bump_work_version() returns trigger
language plpgsql set search_path='' as $$
begin
 if row(new.stage,new.event_date,new.event_time,new.price_kopecks,new.terms,new.brief,new.portions,new.calculation_id)
  is distinct from row(old.stage,old.event_date,old.event_time,old.price_kopecks,old.terms,old.brief,old.portions,old.calculation_id)
 then new.work_version:=old.work_version+1; else new.work_version:=old.work_version; end if;
 return new;
end $$;
drop trigger inquiries_work_version on public.inquiries;
create trigger inquiries_work_version before update of stage,event_date,event_time,price_kopecks,terms,brief,portions,calculation_id
 on public.inquiries for each row execute function private.bump_work_version();

create function public.costing_recipes() returns table(id uuid,title text,weight_grams integer,price_kopecks bigint)
language sql stable security definer set search_path='' as $$
 select p.id,p.title,p.weight_grams,p.price_kopecks from public.products p
 join public.private_recipes r on r.product_id=p.id
 where p.seller_id=public.workshop_id(auth.uid()) and p.status in ('draft','published') order by p.title,p.id;
$$;
revoke all on function public.costing_recipes() from public,anon;
grant execute on function public.costing_recipes() to authenticated;

-- Deterministic costing is performed by the trusted server, as for save_recipe.
-- Recheck ownership, versions, source data and the floor at the database boundary.
create function public.save_order_calculation(p_actor uuid,p_id uuid,p_item uuid,p_version integer,p_token uuid,
 p_recipe jsonb,p_input jsonb,p_snapshot jsonb,p_note text,p_minimum bigint,p_price bigint)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(p_actor); item public.inquiries; old public.order_calculations;
 recipe jsonb; title text; today date; saved uuid;
begin
 select (now() at time zone c.timezone)::date into today from public.sellers s
 join public.cities c on c.id=s.city_id where s.id=shop for update of s;
 if not found then return 'missing'; end if;
 p_note:=nullif(btrim(p_note),'');
 if p_token is null or p_version is null or p_version<1 or p_item is null or p_id is null
  or p_note is null or char_length(p_note) not between 3 and 500
  or p_recipe is null or jsonb_typeof(p_recipe)<>'object'
  or p_input is null or jsonb_typeof(p_input)<>'object'
  or p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' then return 'invalid'; end if;
 select * into old from public.order_calculations where seller_id=shop and submission_id=p_token;
 if found then
  if row(old.inquiry_id,old.product_id,old.work_version,old.recipe,old.input,old.note,old.minimum_kopecks,old.price_kopecks)
   is distinct from row(p_id,p_item,p_version,p_recipe,p_input,p_note,p_minimum,p_price) then return 'invalid'; end if;
  return 'ok';
 end if;
 select * into item from public.inquiries where id=p_id and seller_id=shop for update;
 if not found then return 'missing'; end if;
 if item.work_version<>p_version then return 'stale'; end if;
 if item.stage not in ('request_submitted','clarification','quoted') then return 'invalid'; end if;
 if item.event_date<today then return 'past'; end if;
 if p_minimum is null or p_minimum not between 1 and 1000000000 or p_price is null
  or p_price not between p_minimum and 1000000000 then return 'price'; end if;
 select r.data,p.title into recipe,title from public.products p join public.private_recipes r on r.product_id=p.id
 where p.id=p_item and p.seller_id=shop and p.status in ('draft','published') for update of p,r;
 if not found then return 'missing'; end if;
 if recipe is distinct from p_recipe then return 'recipe_stale'; end if;
 if p_snapshot->'recipe' is distinct from p_recipe or p_snapshot->'input' is distinct from p_input
  or p_snapshot->>'title' is distinct from title
  or p_snapshot->'result'->>'minimum' is distinct from p_minimum::text
  or p_snapshot->'result'->>'price' is distinct from p_price::text then return 'invalid'; end if;
 insert into public.order_calculations(seller_id,inquiry_id,product_id,actor,submission_id,work_version,recipe,input,snapshot,note,minimum_kopecks,price_kopecks)
 values(shop,p_id,p_item,p_actor,p_token,p_version,p_recipe,p_input,p_snapshot,p_note,p_minimum,p_price) returning id into saved;
 update public.inquiries set calculation_id=saved,stage='quoted',price_kopecks=p_price,terms=p_note where id=p_id;
 insert into public.order_events(inquiry_id,actor,before_stage,stage,price_kopecks,note,calculation_id)
 values(p_id,p_actor,item.stage,'quoted',p_price,p_note,saved);
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(p_actor,'order.calculated','inquiry:'||p_id,jsonb_build_object('calculation',saved));
 return 'ok';
end $$;
revoke all on function public.save_order_calculation(uuid,uuid,uuid,integer,uuid,jsonb,jsonb,jsonb,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.save_order_calculation(uuid,uuid,uuid,integer,uuid,jsonb,jsonb,jsonb,text,bigint,bigint) to service_role;

-- A manual quote must not detach or overwrite an existing cost snapshot.
drop function public.move_order(uuid,public.work_status,public.work_status,bigint,text);
create function public.move_order(p_id uuid,p_from public.work_status,p_to public.work_status,p_price bigint,p_note text,p_version integer default null)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); today date; item public.inquiries%rowtype;
 cap integer; available text; note text:=nullif(btrim(p_note),'');
begin
 select (now() at time zone c.timezone)::date into today from public.sellers s
 join public.cities c on c.id=s.city_id where s.id=shop for update of s;
 if not found then return 'missing'; end if;
 select * into item from public.inquiries where id=p_id and seller_id=shop for update;
 if not found then return 'missing'; end if;
 if item.stage is distinct from p_from then return 'stale'; end if;
 if (p_version is not null and p_version<>item.work_version)
  or (p_to='confirmed' and item.calculation_id is not null and p_version is null) then return 'stale'; end if;
 if p_to is null or not (case p_from
   when 'request_submitted' then p_to in ('clarification','quoted','declined')
   when 'clarification' then p_to in ('quoted','declined')
   when 'quoted' then p_to in ('confirmed','declined','clarification')
   when 'confirmed' then p_to in ('in_production','cancelled')
   when 'in_production' then p_to in ('ready','cancelled')
   when 'ready' then p_to in ('completed','cancelled')
   else false end) then return 'invalid'; end if;
 if p_to in ('declined','cancelled','quoted') and note is null then return 'note'; end if;
 if p_to='quoted' and item.calculation_id is not null then return 'calculation_required'; end if;
 if p_to='quoted' and (p_price is null or p_price not between 1 and 1000000000) then return 'price'; end if;
 if p_to in ('quoted','confirmed') and item.event_date<today then return 'past'; end if;
 if p_to='confirmed' then
   if item.calculation_id is not null and not exists(select from public.order_calculations c
    where c.id=item.calculation_id and c.inquiry_id=item.id and c.price_kopecks=item.price_kopecks
    and c.minimum_kopecks<=item.price_kopecks) then return 'calculation_required'; end if;
   if note is null then return 'agreement'; end if;
   available:=private.booking_status(shop,item.event_date);
   if available<>'open' then return available; end if;
 end if;
 update public.inquiries set stage=p_to,
   price_kopecks=case when p_to='quoted' then p_price when p_to='clarification' then null else item.price_kopecks end,
   terms=case when p_to='quoted' then note when p_to='clarification' then null else item.terms end
 where id=p_id;
 insert into public.order_events(inquiry_id,actor,before_stage,stage,price_kopecks,note)
 values(p_id,auth.uid(),p_from,p_to,case when p_to='quoted' then p_price else item.price_kopecks end,note);
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),'order.transition','inquiry:'||p_id,jsonb_build_object('from',p_from,'to',p_to));
 return 'ok';
end $$;

revoke all on function public.move_order(uuid,public.work_status,public.work_status,bigint,text,integer) from public,anon;
grant execute on function public.move_order(uuid,public.work_status,public.work_status,bigint,text,integer) to authenticated;
