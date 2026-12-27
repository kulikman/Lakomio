-- Private single-owner tasks; independent from order stages and calendar capacity.
create table public.workshop_tasks(
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references public.sellers on delete cascade,
 submission_id uuid not null,
 creation_input jsonb not null,
 title text not null check(char_length(title) between 1 and 200),
 due_at timestamptz not null check(isfinite(due_at)),
 inquiry_id uuid references public.inquiries,
 customer_id uuid references auth.users,
 external_customer_id uuid,
 completed_at timestamptz,
 version integer not null default 1 check(version>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(seller_id,submission_id),
 check(num_nonnulls(inquiry_id,customer_id,external_customer_id)<=1),
 foreign key(seller_id,external_customer_id) references public.external_customers(seller_id,id)
);
alter table public.workshop_tasks enable row level security;
revoke all on public.workshop_tasks from public,anon,authenticated;
grant select on public.workshop_tasks to authenticated;
create policy "Own workshop tasks" on public.workshop_tasks for select to authenticated
 using(seller_id=private.current_workshop_id());
create index workshop_tasks_open on public.workshop_tasks(seller_id,due_at,id) where completed_at is null;
create index workshop_tasks_done on public.workshop_tasks(seller_id,completed_at desc,id) where completed_at is not null;

create function private.task_deadline(p_due text,p_zone text) returns timestamptz
language plpgsql stable set search_path='' as $$
declare d timestamptz;
begin
 if p_due is null or p_due !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' then return null; end if;
 d:=p_due::timestamp at time zone p_zone;
 if to_char(d at time zone p_zone,'YYYY-MM-DD"T"HH24:MI')<>p_due then return null; end if;
 return d;
exception when invalid_datetime_format or datetime_field_overflow then return null;
end $$;
revoke all on function private.task_deadline(text,text) from public,anon,authenticated;

create function public.create_workshop_task(p_token uuid,p_title text,p_due text,p_kind text,p_link uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); z text; d timestamptz; payload jsonb;
 old public.workshop_tasks; saved uuid;
begin
 if s is null then return null; end if;
 select c.timezone into z from public.sellers sh join public.cities c on c.id=sh.city_id
 where sh.id=s for update of sh;
 p_title:=private.crm_trim(p_title);
 if p_token is null or p_title is null or char_length(p_title) not between 1 and 200
  or p_kind is null or p_kind not in ('','order','account','external')
  or (p_kind='')<>(p_link is null) then return null; end if;
 payload:=jsonb_build_array(p_title,p_due,p_kind,p_link);
 select * into old from public.workshop_tasks where seller_id=s and submission_id=p_token;
 if found then return case when old.creation_input=payload then old.id else null end; end if;
 d:=private.task_deadline(p_due,z);
 if d is null then return null; end if;
 if p_kind='order' and not exists(select from public.inquiries where id=p_link and seller_id=s)
  or p_kind='external' and not exists(select from public.external_customers where id=p_link and seller_id=s)
  or p_kind='account' and not exists(select from public.inquiries where customer_id=p_link and seller_id=s)
 then return null; end if;
 insert into public.workshop_tasks(seller_id,submission_id,creation_input,title,due_at,inquiry_id,customer_id,external_customer_id)
 values(s,p_token,payload,p_title,d,case when p_kind='order' then p_link end,
  case when p_kind='account' then p_link end,case when p_kind='external' then p_link end)
 returning id into saved;
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),'task.created',saved::text,jsonb_build_object('seller_id',s));
 return saved;
end $$;
revoke all on function public.create_workshop_task(uuid,text,text,text,uuid) from public,anon;
grant execute on function public.create_workshop_task(uuid,text,text,text,uuid) to authenticated;

create function public.change_workshop_task(p_id uuid,p_version integer,p_complete boolean,p_due text)
returns text language plpgsql security definer set search_path='' as $$
declare s uuid:=public.workshop_id(auth.uid()); z text; d timestamptz; old public.workshop_tasks;
begin
 if s is null then return 'missing'; end if;
 select c.timezone into z from public.sellers sh join public.cities c on c.id=sh.city_id
 where sh.id=s for update of sh;
 select * into old from public.workshop_tasks where id=p_id and seller_id=s for update;
 if not found then return 'missing'; end if;
 if p_version is null or p_version<1 or p_version>=2147483647 or p_complete is null then return 'invalid'; end if;
 if old.completed_at is not null then
  return case when p_complete and old.version=p_version+1 then 'ok' else 'completed' end;
 end if;
 if not p_complete then
  d:=private.task_deadline(p_due,z);
  if d is null then return 'invalid'; end if;
  if old.due_at=d then return 'ok'; end if;
 end if;
 if old.version<>p_version then return 'stale'; end if;
 update public.workshop_tasks set due_at=coalesce(d,due_at),
  completed_at=case when p_complete then now() end,version=version+1,updated_at=now() where id=p_id;
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),case when p_complete then 'task.completed' else 'task.rescheduled' end,
  p_id::text,jsonb_build_object('seller_id',s));
 return 'ok';
end $$;
revoke all on function public.change_workshop_task(uuid,integer,boolean,text) from public,anon;
grant execute on function public.change_workshop_task(uuid,integer,boolean,text) to authenticated;
