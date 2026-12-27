-- Private contacts and manual orders share the existing order state machine/capacity.
create or replace function private.current_workshop_id() returns uuid
language sql stable security definer set search_path='' as $$
 select public.workshop_id(auth.uid());
$$;
revoke all on function private.current_workshop_id() from public,anon;
grant execute on function private.current_workshop_id() to authenticated;

create or replace function private.crm_trim(value text) returns text
language sql immutable strict set search_path='' as $$
 select btrim(value,E' \t\n\r\f\013'||U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
$$;
revoke all on function private.crm_trim(text) from public,anon,authenticated;

create table public.external_customers(
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references public.sellers on delete cascade,
 submission_id uuid not null,
 name text not null check(char_length(name) between 1 and 100),
 phone text check(phone ~ '^\+[0-9]{10,15}$'),
 contact text check(char_length(contact) between 1 and 200),
 preferences text not null default '' check(char_length(preferences)<=1000),
 creation_input jsonb not null,
 version integer not null default 1 check(version>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(seller_id,submission_id), unique(seller_id,id)
);
alter table public.external_customers enable row level security;
revoke all on public.external_customers from public,anon,authenticated;
grant select on public.external_customers to authenticated;
create policy "Own external customers" on public.external_customers for select to authenticated
 using(seller_id=private.current_workshop_id());

alter table public.inquiries alter column customer_id drop not null,
 alter column phone drop not null, alter column portions drop not null,
 add column external_customer_id uuid,
 add column source text not null default 'lakomio',
 add column event_time time,
 add column manual_input jsonb,
 add constraint inquiries_external_customer_fk foreign key(seller_id,external_customer_id)
 references public.external_customers(seller_id,id),
 add constraint inquiries_customer_kind check(
  (customer_id is not null and external_customer_id is null and source='lakomio'
    and phone is not null and portions is not null and manual_input is null)
  or (customer_id is null and external_customer_id is not null
    and source in ('phone','telegram','vk','in_person','other') and manual_input is not null)
 );
create unique index inquiries_manual_submission on public.inquiries(seller_id,submission_id)
 where customer_id is null;
create index inquiries_external_history on public.inquiries(seller_id,external_customer_id,created_at desc,id)
 where external_customer_id is not null;
-- The legacy inbox policy must not allow private CRM after workshop access is revoked.
create policy "Manual orders require active workshop" on public.inquiries as restrictive
 for select to authenticated using(customer_id is not null or seller_id=private.current_workshop_id());

-- Recording an unconfirmed manual order does not reserve capacity or notify its author.
drop trigger check_available_day on public.inquiries;
create trigger check_available_day before insert on public.inquiries for each row
 when(new.customer_id is not null or new.stage in ('confirmed','in_production','ready','completed'))
 execute function public.check_available_day();
drop trigger inquiries_notify_seller on public.inquiries;
create trigger inquiries_notify_seller after insert on public.inquiries for each row
 when(new.customer_id is not null) execute function public.notify_new_inquiry();

create function public.save_external_customer(p_id uuid,p_token uuid,p_name text,p_phone text,p_contact text,p_preferences text,p_version integer default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); item public.external_customers%rowtype;
 n text:=private.crm_trim(p_name); ph text:=nullif(regexp_replace(coalesce(p_phone,''),'[[:space:]()-]','','g'),'');
 c text:=nullif(private.crm_trim(p_contact),''); prefs text:=coalesce(private.crm_trim(p_preferences),'');
 input jsonb;
begin
 perform 1 from public.sellers where id=shop for update;
 if not found or n is null or char_length(n) not between 1 and 100
  or (ph is not null and ph !~ '^\+[0-9]{10,15}$') or char_length(c)>200 or char_length(prefs)>1000
 then return null; end if;
 input:=jsonb_build_object('name',n,'phone',ph,'contact',c,'preferences',prefs);
 if p_id is not null then
  select * into item from public.external_customers where id=p_id and seller_id=shop for update;
  if not found then return null; end if;
  if (item.name,item.phone,item.contact,item.preferences) is not distinct from (n,ph,c,prefs) then return item.id; end if;
  if p_version is null or p_version<>item.version then return null; end if;
  update public.external_customers set name=n,phone=ph,contact=c,preferences=prefs,updated_at=now(),version=version+1 where id=item.id;
 else
  if p_token is null then return null; end if;
  select * into item from public.external_customers where seller_id=shop and submission_id=p_token;
  if found then
   if item.creation_input=input then return item.id; end if;
   return null;
  end if;
  insert into public.external_customers(seller_id,submission_id,name,phone,contact,preferences,creation_input)
   values(shop,p_token,n,ph,c,prefs,input) returning * into item;
 end if;
 insert into public.audit_logs(user_id,action,resource)
  values(auth.uid(),'customer.external_saved','seller:'||shop);
 return item.id;
end $$;
revoke all on function public.save_external_customer(uuid,uuid,text,text,text,text,integer) from public,anon;
grant execute on function public.save_external_customer(uuid,uuid,text,text,text,text,integer) to authenticated;

create function public.create_manual_order(p_token uuid,p_customer uuid,p_name text,p_phone text,p_contact text,p_preferences text,
 p_source text,p_date date,p_time text,p_portions integer,p_brief text,p_price bigint)
returns uuid language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); today date; item public.inquiries%rowtype;
 client public.external_customers%rowtype; input jsonb; brief text:=private.crm_trim(p_brief);
 n text:=nullif(private.crm_trim(p_name),''); ph text:=nullif(regexp_replace(coalesce(p_phone,''),'[[:space:]()-]','','g'),'');
 c text:=nullif(private.crm_trim(p_contact),''); prefs text:=coalesce(private.crm_trim(p_preferences),'');
 t text:=nullif(p_time,''); client_id uuid;
begin
 select (now() at time zone c.timezone)::date into today from public.sellers s
  join public.cities c on c.id=s.city_id where s.id=shop for update of s;
 if not found or p_token is null or p_date is null or brief is null or char_length(brief) not between 3 and 500
  or p_source is null or p_source not in ('phone','telegram','vk','in_person','other')
  or (t is not null and t !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  or (p_portions is not null and p_portions not between 1 and 1000)
  or (p_price is not null and p_price not between 1 and 1000000000) then return null; end if;
 input:=jsonb_build_object('customer',p_customer,'name',case when p_customer is null then n end,
  'phone',case when p_customer is null then ph end,'contact',case when p_customer is null then c end,
  'preferences',case when p_customer is null then prefs end,'source',p_source,'date',p_date,
  'time',t,'portions',p_portions,'brief',brief,'price',p_price);
 select * into item from public.inquiries where seller_id=shop and submission_id=p_token and customer_id is null;
 if found then
  if item.manual_input=input then return item.id; end if;
  return null;
 end if;
 if p_date<today then return null; end if;
 if p_customer is null then
  client_id:=public.save_external_customer(null,p_token,n,ph,c,prefs);
 else
  client_id:=p_customer;
 end if;
 select * into client from public.external_customers where id=client_id and seller_id=shop;
 if not found then return null; end if;
 insert into public.inquiries(seller_id,external_customer_id,submission_id,phone,event_date,event_time,
  portions,brief,source,stage,price_kopecks,terms,manual_input)
 values(shop,client.id,p_token,client.phone,p_date,t::time,p_portions,brief,p_source,
  case when p_price is null then 'request_submitted'::public.work_status else 'quoted'::public.work_status end,
  p_price,case when p_price is not null then brief end,input) returning * into item;
 if p_price is not null then
  insert into public.order_events(inquiry_id,actor,before_stage,stage,price_kopecks,note)
   values(item.id,auth.uid(),'request_submitted','quoted',p_price,brief);
 end if;
 insert into public.audit_logs(user_id,action,resource)
  values(auth.uid(),'order.manual_created','inquiry:'||item.id);
 return item.id;
end $$;
revoke all on function public.create_manual_order(uuid,uuid,text,text,text,text,text,date,text,integer,text,bigint) from public,anon;
grant execute on function public.create_manual_order(uuid,uuid,text,text,text,text,text,date,text,integer,text,bigint) to authenticated;

-- Preserve account contacts, while identifying private external contacts explicitly.
drop function public.my_customers();
create function public.my_customers() returns table(
 customer_id uuid,name text,phone text,preferences text,requests integer,completed integer,last_seen timestamptz,
 customer_kind text,contact text,version integer)
language sql stable security definer set search_path='' as $$
 with grouped as (
  select distinct on (i.customer_id) i.seller_id,i.customer_id,i.phone,i.created_at,
   count(*) over (partition by i.customer_id)::integer as requests,
   (count(*) filter(where i.stage='completed') over (partition by i.customer_id))::integer as completed
  from public.inquiries i where i.seller_id=public.workshop_id(auth.uid()) and i.customer_id is not null
  order by i.customer_id,i.created_at desc,i.id
 )
 select g.customer_id,coalesce(n.name,''),g.phone,coalesce(n.preferences,''),g.requests,g.completed,g.created_at,
  'account'::text,null::text,null::integer from grouped g
  left join public.customer_notes n on n.seller_id=g.seller_id and n.customer_id=g.customer_id
 union all
 select c.id,c.name,c.phone,c.preferences,count(i.id)::integer,
  count(i.id) filter(where i.stage='completed')::integer,coalesce(max(i.created_at),c.created_at),'external'::text,c.contact,c.version
 from public.external_customers c left join public.inquiries i on i.seller_id=c.seller_id and i.external_customer_id=c.id
 where c.seller_id=public.workshop_id(auth.uid()) group by c.id;
$$;
revoke all on function public.my_customers() from public,anon;
grant execute on function public.my_customers() to authenticated;

-- Platform support cannot open private manual orders.
create or replace function public.admin_reveal_inquiry_phone(p_inquiry uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  reason text := private.crm_trim(coalesce(p_reason, ''));
  phone_value text;
begin
  if not exists (
    select from public.user_roles
    where user_id = auth.uid() and role in ('support', 'moderator', 'finance', 'admin')
  ) then
    raise insufficient_privilege;
  end if;
  if char_length(reason) not between 1 and 1000 then raise invalid_parameter_value; end if;
  select i.phone into phone_value from public.inquiries i where i.id = p_inquiry and i.customer_id is not null;
  if phone_value is null then return null; end if;
  insert into public.audit_logs (user_id, action, resource, metadata)
  values (auth.uid(), 'admin.contact_revealed', 'inquiry:' || p_inquiry,
    jsonb_build_object('reason', reason));
  return phone_value;
end;
$$;


-- Platform support cannot open private manual orders.
create or replace function public.admin_inquiry(p_id uuid)
returns table (
  id uuid,
  customer_id uuid,
  seller_id uuid,
  seller_profile_id uuid,
  seller_display_name text,
  seller_slug text,
  brief text,
  event_date date,
  portions integer,
  budget_rub integer,
  stage public.work_status,
  price_kopecks bigint,
  terms text,
  masked_phone text,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select from public.user_roles
    where user_id = auth.uid() and role in ('support', 'moderator', 'finance', 'admin')
  ) then
    raise insufficient_privilege;
  end if;
  return query
  select i.id, i.customer_id, i.seller_id, s.profile_id, s.display_name, s.slug,
    i.brief, i.event_date, i.portions, i.budget_rub, i.stage, i.price_kopecks, i.terms,
    case when i.phone is null or char_length(i.phone) < 6 then null
      else left(i.phone, 2) || ' ••• ••• ' ||
        substr(i.phone, char_length(i.phone) - 3, 2) || ' ' || right(i.phone, 2)
    end,
    i.created_at
  from public.inquiries i
  join public.sellers s on s.id = i.seller_id
  where i.id = p_id and i.customer_id is not null;
end;
$$;
