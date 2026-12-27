-- Availability belongs to the workshop, independent of the order's intake channel.
create table public.workshop_calendar(
 seller_id uuid primary key references public.sellers on delete cascade,
 working_days integer[] not null default array[1,2,3,4,5,6,7]
  check(working_days<@array[1,2,3,4,5,6,7] and cardinality(working_days)<=7 and array_position(working_days,null) is null),
 daily_slots integer check(daily_slots between 0 and 999),
 weekly_slots integer check(weekly_slots between 0 and 9999),
 notice_days integer not null default 0 check(notice_days between 0 and 365),
 version integer not null default 1 check(version>0)
);
create table public.workshop_vacations(
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references public.sellers on delete cascade,
 submission_id uuid not null,
 from_day date not null, to_day date not null,
 cancelled_at timestamptz,
 check(to_day>=from_day and to_day-from_day<=365),
 unique(seller_id,submission_id)
);
alter table public.workshop_calendar enable row level security;
alter table public.workshop_vacations enable row level security;
revoke all on public.workshop_calendar,public.workshop_vacations from public,anon,authenticated;
grant select on public.workshop_calendar,public.workshop_vacations to authenticated;
create policy "Own calendar rules" on public.workshop_calendar for select to authenticated
 using(seller_id=private.current_workshop_id());
create policy "Own vacations" on public.workshop_vacations for select to authenticated
 using(seller_id=private.current_workshop_id());
create index workshop_vacations_dates on public.workshop_vacations(seller_id,from_day,to_day) where cancelled_at is null;

create function private.day_capacity(s uuid,d date) returns integer
language sql stable set search_path='' as $$
 select case when exists(select from public.workshop_vacations where seller_id=s and cancelled_at is null and d between from_day and to_day) then 0
  when l.slots is not null then l.slots
  when not extract(isodow from d)::integer=any(coalesce(c.working_days,array[1,2,3,4,5,6,7])) then 0
  else c.daily_slots end
 from public.sellers sh left join public.workshop_calendar c on c.seller_id=sh.id
 left join public.day_limits l on l.seller_id=sh.id and l.day=d where sh.id=s;
$$;
create function private.week_used(s uuid,d date) returns integer
language sql stable set search_path='' as $$
 select count(*)::integer from public.inquiries where seller_id=s
 and event_date>=date_trunc('week',d::timestamp)::date
 and event_date<date_trunc('week',d::timestamp)::date+7
 and stage in ('confirmed','in_production','ready','completed');
$$;
create function private.booking_status(s uuid,d date) returns text
language plpgsql stable set search_path='' as $$
declare today date; notice integer; weekly integer; cap integer;
begin
 select (now() at time zone city.timezone)::date,coalesce(c.notice_days,0),c.weekly_slots
 into today,notice,weekly from public.sellers sh join public.cities city on city.id=sh.city_id
 left join public.workshop_calendar c on c.seller_id=sh.id where sh.id=s;
 if not found or d is null then return 'missing'; end if;
 if d<today then return 'past'; end if;
 if d<today+notice then return 'too_soon'; end if;
 cap:=private.day_capacity(s,d);
 if cap=0 then return 'closed'; end if;
 if cap is not null and cap<=(select count(*) from public.inquiries where seller_id=s and event_date=d
  and stage in ('confirmed','in_production','ready','completed')) then return 'full'; end if;
 if weekly is not null and weekly<=private.week_used(s,d) then return 'week_full'; end if;
 return 'open';
end $$;
revoke all on function private.day_capacity(uuid,date),private.week_used(uuid,date),private.booking_status(uuid,date) from public,anon,authenticated;

-- Expose availability, never counts, vacation details, clients or private settings.
create function public.booking_day(p_slug text,p_day date) returns text
language sql stable security definer set search_path='' as $$
 select coalesce((select private.booking_status(s.id,p_day) from public.sellers s
 join public.cities c on c.id=s.city_id and c.active
 where s.slug=p_slug and s.status='verified'
 and exists(select from public.user_roles where user_id=s.profile_id and role='seller')
 and (select count(distinct consent_type) from public.user_consents where user_id=s.profile_id
  and document_version='2026-12-13' and consent_type in ('terms','personal_data'))=2),'missing');
$$;
revoke all on function public.booking_day(text,date) from public;
grant execute on function public.booking_day(text,date) to anon,authenticated;

create function public.save_workshop_calendar(p_days integer[],p_daily integer,p_weekly integer,p_notice integer,p_version integer)
returns text language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); today date; old public.workshop_calendar; days integer[];
begin
 if s is null then return 'missing'; end if;
 select (now() at time zone c.timezone)::date into today from public.sellers sh join public.cities c on c.id=sh.city_id where sh.id=s for update of sh;
 if p_days is null or cardinality(p_days)>7 or exists(select from unnest(p_days) n where n is null or n not between 1 and 7)
  or p_daily not between 0 and 999 or p_weekly not between 0 and 9999 or p_notice is null or p_notice not between 0 and 365
  or p_version is null or p_version not between 0 and 2147483646 then return 'invalid'; end if;
 days:=array(select distinct n from unnest(p_days) n order by n);
 select * into old from public.workshop_calendar where seller_id=s;
 if found and old.working_days=days and old.daily_slots is not distinct from p_daily
  and old.weekly_slots is not distinct from p_weekly and old.notice_days=p_notice then return 'ok'; end if;
 if coalesce(old.version,0)<>p_version then return 'stale'; end if;
 if exists(select from public.inquiries i left join public.day_limits l on l.seller_id=s and l.day=i.event_date
  where i.seller_id=s and i.event_date>=today and i.stage in ('confirmed','in_production','ready','completed')
  group by i.event_date,l.slots having count(*)>case when l.slots is not null then l.slots
   when extract(isodow from i.event_date)::integer=any(days) then p_daily else 0 end)
  or (p_weekly is not null and exists(select from public.inquiries where seller_id=s
   and event_date>=date_trunc('week',today::timestamp)::date and stage in ('confirmed','in_production','ready','completed')
   group by date_trunc('week',event_date::timestamp) having count(*)>p_weekly)) then return 'busy'; end if;
 insert into public.workshop_calendar(seller_id,working_days,daily_slots,weekly_slots,notice_days)
 values(s,days,p_daily,p_weekly,p_notice) on conflict(seller_id) do update set working_days=excluded.working_days,
 daily_slots=excluded.daily_slots,weekly_slots=excluded.weekly_slots,notice_days=excluded.notice_days,version=workshop_calendar.version+1;
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'calendar.rules','seller:'||s);
 return 'ok';
end $$;
create function public.add_workshop_vacation(p_token uuid,p_from date,p_to date) returns text
language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); today date; old public.workshop_vacations;
begin
 if s is null then return 'missing'; end if;
 select (now() at time zone c.timezone)::date into today from public.sellers sh join public.cities c on c.id=sh.city_id where sh.id=s for update of sh;
 if p_token is null or p_from is null or p_to is null or p_to<p_from or p_to-p_from>365 then return 'invalid'; end if;
 select * into old from public.workshop_vacations where seller_id=s and submission_id=p_token;
 if found then return case when old.from_day<>p_from or old.to_day<>p_to then 'invalid' when old.cancelled_at is not null then 'stale' else 'ok' end; end if;
 if p_from<today then return 'past'; end if;
 if exists(select from public.inquiries where seller_id=s and event_date between p_from and p_to
  and stage in ('confirmed','in_production','ready','completed')) then return 'busy'; end if;
 insert into public.workshop_vacations(seller_id,submission_id,from_day,to_day) values(s,p_token,p_from,p_to);
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'calendar.vacation','seller:'||s);
 return 'ok';
end $$;
create function public.cancel_workshop_vacation(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); old public.workshop_vacations;
begin
 if s is null then return 'missing'; end if;
 perform 1 from public.sellers where id=s for update;
 select * into old from public.workshop_vacations where id=p_id and seller_id=s;
 if not found then return 'missing'; end if;
 if old.cancelled_at is not null then return 'ok'; end if;
 update public.workshop_vacations set cancelled_at=now() where id=p_id;
 insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'calendar.vacation_cancelled',p_id::text);
 return 'ok';
end $$;
revoke all on function public.save_workshop_calendar(integer[],integer,integer,integer,integer),public.add_workshop_vacation(uuid,date,date),public.cancel_workshop_vacation(uuid) from public,anon;
grant execute on function public.save_workshop_calendar(integer[],integer,integer,integer,integer),public.add_workshop_vacation(uuid,date,date),public.cancel_workshop_vacation(uuid) to authenticated;

alter table public.day_limits add column version integer not null default 1 check(version>0);

create or replace function public.set_day_limit(p_day date,p_slots integer) returns text
language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); today date; cap integer;
begin
 select (now() at time zone city.timezone)::date,
  case when p_slots is not null then p_slots when extract(isodow from p_day)::integer=any(coalesce(c.working_days,array[1,2,3,4,5,6,7])) then c.daily_slots else 0 end
 into today,cap from public.sellers sh join public.cities city on city.id=sh.city_id
 left join public.workshop_calendar c on c.seller_id=sh.id where sh.id=s for update of sh;
 if not found or p_day is null or p_day<today or p_slots not between 0 and 999 then return 'invalid'; end if;
 if cap is not null and cap<(select count(*) from public.inquiries where seller_id=s and event_date=p_day
  and stage in ('confirmed','in_production','ready','completed')) then return 'busy'; end if;
 if p_slots is null then delete from public.day_limits where seller_id=s and day=p_day;
 else insert into public.day_limits(seller_id,day,slots) values(s,p_day,p_slots) on conflict(seller_id,day) do update set slots=p_slots,version=day_limits.version+1; end if;
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),'calendar.capacity','seller:'||s,jsonb_build_object('day',p_day,'slots',p_slots));
 return 'ok';
end $$;

create function public.set_day_override(p_day date,p_slots integer,p_version integer) returns text
language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); old public.day_limits;
begin
 if s is null then return 'missing'; end if;
 perform 1 from public.sellers where id=s for update;
 select * into old from public.day_limits where seller_id=s and day=p_day;
 if old.slots is not distinct from p_slots then return 'ok'; end if;
 if p_version is null or coalesce(old.version,0)<>p_version then return 'stale'; end if;
 return public.set_day_limit(p_day,p_slots);
end $$;
revoke all on function public.set_day_override(date,integer,integer) from public,anon;
grant execute on function public.set_day_override(date,integer,integer) to authenticated;

drop function public.workshop_month(date);
create function public.workshop_month(p_day date) returns table(day date,slots integer,used integer,requests integer,
 week_used integer,week_slots integer,availability text,override_slots integer,override_version integer)
language sql stable security definer set search_path='' as $$
 with params as (select date_trunc('month',p_day::timestamp)::date first_day,public.workshop_id(auth.uid()) s),
 days as (select s,first_day+n d from params cross join generate_series(0,30) n where s is not null and first_day+n<first_day+interval '1 month')
 select d,private.day_capacity(s,d),
  (select count(*)::integer from public.inquiries where seller_id=s and event_date=d and stage in ('confirmed','in_production','ready','completed')),
  (select count(*)::integer from public.inquiries where seller_id=s and event_date=d and stage in ('request_submitted','clarification','quoted')),
  private.week_used(s,d),c.weekly_slots,private.booking_status(s,d),l.slots,coalesce(l.version,0)
 from days left join public.workshop_calendar c on c.seller_id=s left join public.day_limits l on l.seller_id=s and l.day=d order by d;
$$;
revoke all on function public.workshop_month(date) from public,anon;
grant execute on function public.workshop_month(date) to authenticated;

create or replace function public.move_order(p_id uuid,p_from public.work_status,p_to public.work_status,p_price bigint,p_note text)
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

create or replace function public.check_available_day() returns trigger
language plpgsql security definer set search_path='' as $$
declare available text;
begin
 if not exists(select from public.inquiries where customer_id=new.customer_id and submission_id=new.submission_id) then
  available:=private.booking_status(new.seller_id,new.event_date);
  if available<>'open' then raise exception '%',case when available='full' then 'day_full' else available end using errcode='P0001'; end if;
 end if;
 return new;
end $$;

-- Keep a seller-authored native-customer repeat private without fabricating a buyer request.
alter table public.inquiries add column repeat_of uuid references public.inquiries,
 add column repeat_customer_id uuid references auth.users,
 drop constraint inquiries_customer_kind,
 add constraint inquiries_customer_kind check(
  (customer_id is not null and external_customer_id is null and repeat_customer_id is null and repeat_of is null
   and source='lakomio' and phone is not null and portions is not null and manual_input is null)
  or (customer_id is null and external_customer_id is not null and repeat_customer_id is null
   and source in ('phone','telegram','vk','in_person','other') and manual_input is not null)
  or (customer_id is null and external_customer_id is null and repeat_customer_id is not null and repeat_of is not null
   and source='other' and manual_input is not null)
 );
create index inquiries_repeat_customer on public.inquiries(seller_id,repeat_customer_id,created_at desc,id) where repeat_customer_id is not null;

create function public.repeat_order(p_source uuid,p_token uuid,p_date date,p_time text,p_portions integer,p_brief text,p_price bigint,p_terms text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); old public.inquiries; saved public.inquiries;
 payload jsonb; available text; saved_id uuid; account_id uuid; ph text;
begin
 if s is null then return jsonb_build_object('code','missing'); end if;
 perform 1 from public.sellers where id=s for update;
 select * into old from public.inquiries where id=p_source and seller_id=s and stage='completed';
 if not found then return jsonb_build_object('code','missing'); end if;
 p_brief:=private.crm_trim(p_brief); p_terms:=private.crm_trim(p_terms); p_time:=nullif(p_time,'');
 if p_token is null or p_date is null or p_brief is null or char_length(p_brief) not between 3 and 1000
  or p_terms is null or char_length(p_terms) not between 3 and 500 or p_price is null or p_price not between 1 and 1000000000
  or p_portions not between 1 and 1000 or (p_time is not null and p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
 then return jsonb_build_object('code','invalid'); end if;
 payload:=jsonb_build_array(p_source,p_date,p_time,p_portions,p_brief,p_price,p_terms);
 select * into saved from public.inquiries where seller_id=s and customer_id is null and submission_id=p_token;
 if found then
  return case when saved.manual_input=payload then jsonb_build_object('code','ok','id',saved.id) else jsonb_build_object('code','invalid') end;
 end if;
 available:=private.booking_status(s,p_date);
 if available<>'open' then return jsonb_build_object('code',available); end if;
 account_id:=coalesce(old.customer_id,old.repeat_customer_id);
 if account_id is not null then
  select phone into ph from public.inquiries where seller_id=s and customer_id=account_id order by created_at desc,id limit 1;
 end if;
 insert into public.inquiries(seller_id,customer_id,repeat_customer_id,external_customer_id,submission_id,source,
  event_date,event_time,portions,phone,brief,stage,price_kopecks,terms,manual_input,repeat_of)
 values(s,null,account_id,old.external_customer_id,p_token,case when account_id is not null then 'other' else old.source end,
  p_date,p_time::time,p_portions,ph,p_brief,'quoted',p_price,p_terms,payload,p_source) returning id into saved_id;
 insert into public.order_events(inquiry_id,actor,before_stage,stage,price_kopecks,note)
 values(saved_id,auth.uid(),'request_submitted','quoted',p_price,p_terms);
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),'order.repeated',saved_id::text,jsonb_build_object('source',p_source));
 return jsonb_build_object('code','ok','id',saved_id);
end $$;
revoke all on function public.repeat_order(uuid,uuid,date,text,integer,text,bigint,text) from public,anon;
grant execute on function public.repeat_order(uuid,uuid,date,text,integer,text,bigint,text) to authenticated;

create or replace function public.my_customers() returns table(
 customer_id uuid,name text,phone text,preferences text,requests integer,completed integer,last_seen timestamptz,
 customer_kind text,contact text,version integer)
language sql stable security definer set search_path='' as $$
 with account_orders as (
  select i.seller_id,coalesce(i.customer_id,i.repeat_customer_id) client,i.phone,i.created_at,i.id,i.stage
  from public.inquiries i where i.seller_id=public.workshop_id(auth.uid())
   and coalesce(i.customer_id,i.repeat_customer_id) is not null
 ), grouped as (
  select distinct on (client) seller_id,client,phone,created_at,
   count(*) over (partition by client)::integer requests,
   (count(*) filter(where stage='completed') over (partition by client))::integer completed
  from account_orders order by client,created_at desc,id
 )
 select g.client,coalesce(n.name,''),g.phone,coalesce(n.preferences,''),g.requests,g.completed,g.created_at,
  'account'::text,null::text,null::integer from grouped g
  left join public.customer_notes n on n.seller_id=g.seller_id and n.customer_id=g.client
 union all
 select c.id,c.name,c.phone,c.preferences,count(i.id)::integer,
  count(i.id) filter(where i.stage='completed')::integer,coalesce(max(i.created_at),c.created_at),'external'::text,c.contact,c.version
 from public.external_customers c left join public.inquiries i on i.seller_id=c.seller_id and i.external_customer_id=c.id
 where c.seller_id=public.workshop_id(auth.uid()) group by c.id;
$$;
