-- A reservation moves atomically; its own slot must not block a same-week transfer.
alter table public.inquiries add column work_version integer not null default 1 check(work_version>0);
create function private.bump_work_version() returns trigger
language plpgsql set search_path='' as $$
begin
 if row(new.stage,new.event_date,new.event_time,new.price_kopecks,new.terms,new.brief,new.portions)
  is distinct from row(old.stage,old.event_date,old.event_time,old.price_kopecks,old.terms,old.brief,old.portions)
 then new.work_version:=old.work_version+1; else new.work_version:=old.work_version; end if;
 return new;
end $$;
revoke all on function private.bump_work_version() from public,anon,authenticated;
create trigger inquiries_work_version before update of stage,event_date,event_time,price_kopecks,terms,brief,portions
 on public.inquiries for each row execute function private.bump_work_version();

alter table public.order_events add column kind text not null default 'stage',
 add column previous_date date, add column next_date date, add column submission_id uuid,
 add column reschedule_input jsonb,
 add constraint order_events_kind check(
  (kind='stage' and previous_date is null and next_date is null and submission_id is null and reschedule_input is null)
  or (kind='reschedule' and previous_date is not null and next_date is not null and previous_date<>next_date
   and submission_id is not null and reschedule_input is not null and before_stage=stage)
 );
create unique index order_events_reschedule_token on public.order_events(inquiry_id,submission_id) where submission_id is not null;

create function private.week_used(s uuid,d date,p_exclude uuid) returns integer
language sql stable set search_path='' as $$
 select count(*)::integer from public.inquiries where seller_id=s and id is distinct from p_exclude
 and event_date>=date_trunc('week',d::timestamp)::date and event_date<date_trunc('week',d::timestamp)::date+7
 and stage in ('confirmed','in_production','ready','completed');
$$;
create or replace function private.week_used(s uuid,d date) returns integer
language sql stable set search_path='' as $$select private.week_used(s,d,null);$$;
create function private.booking_status(s uuid,d date,p_exclude uuid,p_notice boolean) returns text
language plpgsql stable set search_path='' as $$
declare today date; notice integer; weekly integer; cap integer;
begin
 select (now() at time zone city.timezone)::date,coalesce(c.notice_days,0),c.weekly_slots
 into today,notice,weekly from public.sellers sh join public.cities city on city.id=sh.city_id
 left join public.workshop_calendar c on c.seller_id=sh.id where sh.id=s;
 if not found or d is null then return 'missing'; end if;
 if d<today then return 'past'; end if;
 if p_notice and d<today+notice then return 'too_soon'; end if;
 cap:=private.day_capacity(s,d);
 if cap=0 then return 'closed'; end if;
 if cap is not null and cap<=(select count(*) from public.inquiries where seller_id=s and event_date=d
  and id is distinct from p_exclude and stage in ('confirmed','in_production','ready','completed')) then return 'full'; end if;
 if weekly is not null and weekly<=private.week_used(s,d,p_exclude) then return 'week_full'; end if;
 return 'open';
end $$;
create or replace function private.booking_status(s uuid,d date) returns text
language sql stable set search_path='' as $$select private.booking_status(s,d,null,true);$$;
revoke all on function private.week_used(uuid,date,uuid),private.booking_status(uuid,date,uuid,boolean) from public,anon,authenticated;

create function public.reschedule_day(p_id uuid,p_day date) returns text
language plpgsql stable security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); item public.inquiries;
begin
 select * into item from public.inquiries where seller_id=s and id=p_id;
 if not found then return 'missing'; end if;
 if item.stage not in ('confirmed','in_production','ready') then return 'status'; end if;
 if item.event_date=p_day then return 'same_date'; end if;
 return private.booking_status(s,p_day,item.id,false);
end $$;

create function public.reschedule_order(p_id uuid,p_token uuid,p_version integer,p_day date,p_note text,p_agreed boolean)
returns text language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); item public.inquiries; event public.order_events;
 payload jsonb; available text; reason text:=private.crm_trim(p_note);
begin
 if s is null then return 'missing'; end if;
 perform 1 from public.sellers where id=s for update;
 select * into item from public.inquiries where seller_id=s and id=p_id for update;
 if not found then return 'missing'; end if;
 if p_token is null or p_version is null or p_version not between 1 and 2147483646 or p_day is null then return 'invalid'; end if;
 payload:=jsonb_build_array(p_version,p_day,reason,p_agreed);
 select * into event from public.order_events where inquiry_id=p_id and submission_id=p_token;
 if found then return case when event.reschedule_input=payload then 'ok' else 'invalid' end; end if;
 if item.stage not in ('confirmed','in_production','ready') then return 'status'; end if;
 if item.work_version<>p_version then return 'stale'; end if;
 if p_agreed is distinct from true then return 'agreement'; end if;
 if reason is null or char_length(reason) not between 3 and 350 then return 'note'; end if;
 if item.event_date=p_day then return 'same_date'; end if;
 available:=private.booking_status(s,p_day,p_id,false);
 if available<>'open' then return available; end if;
 update public.inquiries set event_date=p_day where id=p_id;
 insert into public.order_events(inquiry_id,actor,before_stage,stage,price_kopecks,note,kind,previous_date,next_date,submission_id,reschedule_input)
 values(p_id,auth.uid(),item.stage,item.stage,item.price_kopecks,reason,'reschedule',item.event_date,p_day,p_token,payload);
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),'order.rescheduled','inquiry:'||p_id,jsonb_build_object('from',item.event_date,'to',p_day));
 return 'ok';
end $$;
revoke all on function public.reschedule_day(uuid,date),public.reschedule_order(uuid,uuid,integer,date,text,boolean) from public,anon;
grant execute on function public.reschedule_day(uuid,date),public.reschedule_order(uuid,uuid,integer,date,text,boolean) to authenticated;

-- Keep the existing buyer ownership and note filters. Internal transfer reasons stay private.
drop function public.my_inquiry_events(uuid);
create function public.my_inquiry_events(p_id uuid)
returns table(id bigint,stage public.work_status,price_kopecks bigint,note text,created_at timestamptz,kind text,previous_date date,next_date date)
language sql stable security definer set search_path='' as $$
 select e.id,e.stage,e.price_kopecks,
  case when e.kind='stage' and e.stage in ('quoted','declined','cancelled') then e.note else null end,
  e.created_at,e.kind,e.previous_date,e.next_date
 from public.order_events e join public.inquiries i on i.id=e.inquiry_id
 where e.inquiry_id=p_id and i.customer_id=auth.uid() order by e.id;
$$;
revoke all on function public.my_inquiry_events(uuid) from public,anon;
grant execute on function public.my_inquiry_events(uuid) to authenticated;

-- Date changes are not a second confirmation notification.
create or replace function public.notify_order_stage()
returns trigger language plpgsql security definer set search_path = '' as $$
declare recipient uuid; title text; kind text;
begin
  if new.kind='reschedule' then return new; end if;
  select i.customer_id into recipient from public.inquiries i where i.id = new.inquiry_id;
  if recipient is null then return new; end if;
  title := case new.stage::text
    when 'quoted' then 'Кондитер предложил цену'
    when 'confirmed' then 'Заказ подтверждён'
    when 'ready' then 'Заказ готов к выдаче'
    when 'completed' then 'Заказ выдан'
    when 'declined' then 'Кондитер отклонил запрос'
    when 'cancelled' then 'Заказ отменён'
    else null
  end;
  if title is null then return new; end if;
  kind := case new.stage::text
    when 'quoted' then 'info'
    when 'declined' then 'warning'
    when 'cancelled' then 'warning'
    else 'success'
  end;
  insert into public.notifications (user_id, title, href, kind)
  values (recipient, title, '/account/requests/' || new.inquiry_id, kind);
  return new;
end;
$$;

-- A retry of the original request still uses its original date, not the transferred one.
create or replace function public.submit_inquiry(p_slug text,p_user uuid,p_token uuid,p_phone text,
  p_date date,p_portions integer,p_budget integer,p_brief text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare shop uuid; zone text;
begin
  select s.id,c.timezone into shop,zone from public.sellers s
    join public.cities c on c.id=s.city_id and c.active
    join public.user_roles r on r.user_id=s.profile_id and r.role='seller'
    where s.slug=p_slug and s.status='verified' and s.profile_id<>p_user
    for share of s,r,c;
  if shop is null or (select count(distinct consent_type) from public.user_consents where user_id=p_user
      and document_version='2026-12-13' and consent_type in ('terms','personal_data')) <> 2
  then return false; end if;
  if exists(select from public.inquiries i where i.customer_id=p_user and i.submission_id=p_token
    and i.seller_id=shop and coalesce((select e.previous_date from public.order_events e where e.inquiry_id=i.id and e.kind='reschedule' order by e.id limit 1),i.event_date)=p_date
    and i.portions=p_portions and i.budget_rub is not distinct from p_budget and i.brief=p_brief and i.phone=p_phone) then return true; end if;
  if p_date < (now() at time zone zone)::date then return false; end if;
  insert into public.inquiries (seller_id,customer_id,submission_id,phone,event_date,portions,budget_rub,brief)
    values(shop,p_user,p_token,p_phone,p_date,p_portions,p_budget,p_brief)
    on conflict(customer_id,submission_id) do nothing;
  return exists(select from public.inquiries i where i.customer_id=p_user and i.submission_id=p_token
    and i.seller_id=shop and coalesce((select e.previous_date from public.order_events e where e.inquiry_id=i.id and e.kind='reschedule' order by e.id limit 1),i.event_date)=p_date
    and i.portions=p_portions and i.budget_rub is not distinct from p_budget and i.brief=p_brief and i.phone=p_phone);
end $$;
