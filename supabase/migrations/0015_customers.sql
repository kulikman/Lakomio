-- Only a customer who has contacted this shop can have a seller's note.
create index inquiries_customer_history on public.inquiries(seller_id,customer_id,created_at desc,id);
create table public.customer_notes(
 seller_id uuid not null references public.sellers on delete cascade,
 customer_id uuid not null references auth.users on delete cascade,
 name text not null check(char_length(name)<=100),
 preferences text not null check(char_length(preferences)<=1000),
 primary key(seller_id,customer_id)
);
alter table public.customer_notes enable row level security;
revoke all on public.customer_notes from public,anon,authenticated;

create function public.my_customers() returns table(
 customer_id uuid,name text,phone text,preferences text,requests integer,completed integer,last_seen timestamptz)
language sql stable security definer set search_path='' as $$
 with grouped as (
   select distinct on (i.customer_id) i.seller_id,i.customer_id,i.phone,i.created_at,
     count(*) over (partition by i.customer_id)::integer as requests,
     (count(*) filter(where i.stage='completed') over (partition by i.customer_id))::integer as completed
   from public.inquiries i where i.seller_id=public.workshop_id(auth.uid())
   order by i.customer_id,i.created_at desc,i.id
 )
 select g.customer_id,coalesce(n.name,''),g.phone,coalesce(n.preferences,''),g.requests,g.completed,g.created_at
 from grouped g left join public.customer_notes n on n.seller_id=g.seller_id and n.customer_id=g.customer_id;
$$;

create function public.save_customer(p_customer uuid,p_name text,p_preferences text)
returns boolean language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid());
begin
 if not exists(select from public.inquiries where seller_id=shop and customer_id=p_customer) then return false; end if;
 insert into public.customer_notes as n(seller_id,customer_id,name,preferences)
 values(shop,p_customer,btrim(p_name),btrim(p_preferences))
 on conflict(seller_id,customer_id) do update set name=excluded.name,preferences=excluded.preferences
 where (n.name,n.preferences) is distinct from (excluded.name,excluded.preferences);
 if found then
   insert into public.audit_logs(user_id,action,resource) values(auth.uid(),'customer.updated','seller:'||shop);
 end if;
 return true;
end $$;
revoke all on function public.my_customers(), public.save_customer(uuid,text,text) from public,anon;
grant execute on function public.my_customers(), public.save_customer(uuid,text,text) to authenticated;

create policy "Notes available through owner functions only" on public.customer_notes for select to anon,authenticated using(false);
