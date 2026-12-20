-- Pilot: one accepted inquiry occupies one production slot on the handover date.
create type public.work_status as enum ('request_submitted','clarification','quoted','confirmed','in_production','ready','completed','declined','cancelled');
alter table public.inquiries add column stage public.work_status not null default 'request_submitted',
 add column price_kopecks bigint check(price_kopecks between 1 and 1000000000),
 add column terms text check(char_length(terms) between 1 and 500);
create index inquiries_day on public.inquiries(seller_id,event_date,stage);
create table public.day_limits(
 seller_id uuid not null references public.sellers on delete cascade,
 day date not null,
 slots integer not null check(slots between 0 and 999),
 primary key(seller_id,day)
);
create table public.order_events(
 id bigint generated always as identity primary key,
 inquiry_id uuid not null references public.inquiries on delete cascade,
 actor uuid references auth.users on delete set null,
 before_stage public.work_status not null,
 stage public.work_status not null,
 price_kopecks bigint,
 note text check(char_length(note)<=500),
 created_at timestamptz not null default now()
);
create index order_events_inquiry on public.order_events(inquiry_id,id desc);
alter table public.day_limits enable row level security;
alter table public.order_events enable row level security;
revoke all on public.day_limits,public.order_events from public,anon,authenticated;
grant select on public.day_limits,public.order_events to authenticated;
create policy "Own limits" on public.day_limits for select to authenticated using(
 seller_id in (select id from public.my_application() where status='verified')
 and exists(select from public.user_roles where user_id=auth.uid() and role='seller'));
create policy "Own order history" on public.order_events for select to authenticated
 using (inquiry_id in (select id from public.inquiries));

create function public.workshop_month(p_day date) returns table(day date,slots integer,used integer,requests integer)
language sql stable security definer set search_path='' as $$
 with params as (select date_trunc('month',p_day::timestamp)::date as first_day,public.workshop_id(auth.uid()) as shop),
 days as (select shop,first_day+n as d from params cross join generate_series(0,30) n
    where shop is not null and first_day+n<first_day+interval '1 month')
 select d,l.slots,
   count(i.id) filter(where i.stage in ('confirmed','in_production','ready','completed'))::integer,
   count(i.id) filter(where i.stage in ('request_submitted','clarification','quoted'))::integer
 from days left join public.day_limits l on l.seller_id=shop and l.day=d
 left join public.inquiries i on i.seller_id=shop and i.event_date=d
 group by d,l.slots order by d;
$$;

-- Capacity changes and confirmations take the same lock, always before the order lock.
create function public.set_day_limit(p_day date,p_slots integer)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); today date;
begin
 select (now() at time zone c.timezone)::date into today from public.sellers s
 join public.cities c on c.id=s.city_id where s.id=shop for update of s;
 if not found or p_day is null or p_day<today or p_slots not between 0 and 999 then return 'invalid'; end if;
 if p_slots is null then
   delete from public.day_limits where seller_id=shop and day=p_day;
 else
   if p_slots<(select count(*) from public.inquiries where seller_id=shop and event_date=p_day
     and stage in ('confirmed','in_production','ready','completed')) then return 'busy'; end if;
   insert into public.day_limits values(shop,p_day,p_slots)
    on conflict(seller_id,day) do update set slots=p_slots;
 end if;
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),'calendar.capacity','seller:'||shop,jsonb_build_object('day',p_day,'slots',p_slots));
 return 'ok';
end $$;

create function public.move_order(p_id uuid,p_from public.work_status,p_to public.work_status,p_price bigint,p_note text)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); today date; item public.inquiries%rowtype;
 cap integer; note text:=nullif(btrim(p_note),'');
begin
 select (now() at time zone c.timezone)::date into today from public.sellers s
 join public.cities c on c.id=s.city_id where s.id=shop for update of s;
 if not found then return 'missing'; end if;
 select * into item from public.inquiries where id=p_id and seller_id=shop for update;
 if not found then return 'missing'; end if;
 if item.stage is distinct from p_from then return 'stale'; end if;
 if p_to is null or not (case p_from
   when 'request_submitted' then p_to in ('clarification','quoted','declined')
   when 'clarification' then p_to in ('quoted','declined')
   when 'quoted' then p_to in ('confirmed','declined','clarification')
   when 'confirmed' then p_to in ('in_production','cancelled')
   when 'in_production' then p_to in ('ready','cancelled')
   when 'ready' then p_to in ('completed','cancelled')
   else false end) then return 'invalid'; end if;
 if p_to in ('declined','cancelled','quoted') and note is null then return 'note'; end if;
 if p_to='quoted' and (p_price is null or p_price not between 1 and 1000000000) then return 'price'; end if;
 if p_to in ('quoted','confirmed') and item.event_date<today then return 'past'; end if;
 if p_to='confirmed' then
   if note is null then return 'agreement'; end if;
   select slots into cap from public.day_limits where seller_id=shop and day=item.event_date;
   if cap is not null and cap<=(select count(*) from public.inquiries where seller_id=shop
     and event_date=item.event_date and stage in ('confirmed','in_production','ready','completed')) then return 'full'; end if;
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
revoke all on function public.workshop_month(date),public.set_day_limit(date,integer),public.move_order(uuid,public.work_status,public.work_status,bigint,text) from public,anon;
grant execute on function public.workshop_month(date),public.set_day_limit(date,integer),public.move_order(uuid,public.work_status,public.work_status,bigint,text) to authenticated;

-- submit_inquiry already holds a share lock on the shop. Retries stay idempotent.
create function public.check_available_day() returns trigger language plpgsql security definer set search_path='' as $$
declare cap integer;
begin
 select slots into cap from public.day_limits where seller_id=new.seller_id and day=new.event_date;
 if cap is not null and not exists(select from public.inquiries where customer_id=new.customer_id and submission_id=new.submission_id)
   and cap<=(select count(*) from public.inquiries where seller_id=new.seller_id and event_date=new.event_date
     and stage in ('confirmed','in_production','ready','completed')) then
    raise exception 'day_full' using errcode='P0001';
 end if;
 return new;
end $$;
revoke all on function public.check_available_day() from public,anon,authenticated;
create trigger check_available_day before insert on public.inquiries for each row execute function public.check_available_day();
