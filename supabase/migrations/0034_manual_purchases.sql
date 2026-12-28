-- Each version records the complete receipt line as entered. No client updates or deletes.
create table public.purchase_revisions (
 seller_id uuid not null references public.sellers on delete cascade,
 receipt_id uuid not null,
 version integer not null check (version > 0),
 submission_id uuid not null,
 actor uuid references auth.users on delete set null,
 recorded_at timestamptz not null default now(),
 bought_on date not null check (isfinite(bought_on)),
 kind text not null check (kind in ('ingredient','packaging')),
 name text not null check (char_length(name) between 1 and 100),
 supplier text not null check (char_length(supplier)<=120),
 packs integer not null check (packs between 1 and 99999),
 pack_unit text not null check (pack_unit in ('g','kg','ml','l','pc') and (kind='ingredient' or pack_unit='pc')),
 pack_size100 bigint not null check (pack_size100 between 1 and 100000000 and (pack_unit<>'pc' or pack_size100%100=0)),
 amount_kopecks bigint not null check (amount_kopecks between 0 and 1000000000),
 reason text not null check ((version=1 and reason='') or (version>1 and char_length(reason) between 3 and 300)),
 quantity100 bigint generated always as (packs::bigint*pack_size100*case when pack_unit in ('kg','l') then 1000 else 1 end) stored,
 check (quantity100 between 1 and 1000000000000),
 primary key (seller_id,receipt_id,version), unique (seller_id,submission_id)
);
alter table public.purchase_revisions enable row level security;
revoke all on public.purchase_revisions from public,anon,authenticated,service_role;
grant select on public.purchase_revisions to authenticated;
create policy "Own purchase revisions" on public.purchase_revisions for select to authenticated
 using (seller_id=private.current_workshop_id());

-- Latest version per receipt, including corrections that move it to a different material.
create function public.purchase_receipts() returns setof public.purchase_revisions
language sql stable security invoker set search_path='' as $$
 select distinct on (r.receipt_id) r.* from public.purchase_revisions r
 order by r.receipt_id,r.version desc
$$;
revoke all on function public.purchase_receipts() from public,anon;
grant execute on function public.purchase_receipts() to authenticated;

create function public.purchase_stock()
returns table(kind text,name text,base_unit text,quantity100 text,unit_kopecks bigint)
language sql stable security invoker set search_path='' as $$
 with latest as (
   select r.*,case pack_unit when 'kg' then 'g' when 'l' then 'ml' else pack_unit end as base
   from public.purchase_receipts() r
 )
 select l.kind,min(l.name),l.base,sum(l.quantity100)::text,
   round(sum(l.amount_kopecks)*case when l.base='pc' then 100 else 100000 end/sum(l.quantity100))::bigint
 from latest l group by l.kind,lower(l.name collate pg_catalog."und-x-icu"),l.base
$$;
revoke all on function public.purchase_stock() from public,anon;
grant execute on function public.purchase_stock() to authenticated;

create function public.record_purchase(p_token uuid,p_receipt uuid,p_version integer,p_day date,
 p_kind text,p_name text,p_supplier text,p_packs integer,p_unit text,p_size bigint,p_amount bigint,p_free boolean,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare shop uuid:=public.workshop_id(auth.uid()); today date; receipt uuid:=coalesce(p_receipt,p_token);
 old public.purchase_revisions; latest integer;
begin
 select (now() at time zone c.timezone)::date into today from public.sellers s
 join public.cities c on c.id=s.city_id where s.id=shop for update of s;
 if not found then return 'missing'; end if;
 p_name:=regexp_replace(private.crm_trim(p_name),'[[:space:]]+',' ','g');
 p_supplier:=coalesce(private.crm_trim(p_supplier),'');
 p_reason:=coalesce(private.crm_trim(p_reason),'');
 if p_token is null or p_version is null or p_version not between 0 and 999999999 or (p_receipt is null)<>(p_version=0)
 or p_day is null or not isfinite(p_day) or p_day>today
 or p_kind is null or p_kind not in ('ingredient','packaging') or p_name is null or char_length(p_name) not between 1 and 100
 or char_length(p_supplier)>120 or p_packs is null or p_packs not between 1 and 99999
 or p_unit is null or p_unit not in ('g','kg','ml','l','pc') or (p_kind='packaging' and p_unit<>'pc')
 or p_size is null or p_size not between 1 and 100000000 or (p_unit='pc' and p_size%100<>0)
 or p_packs::numeric*p_size*(case when p_unit in ('kg','l') then 1000 else 1 end)>1000000000000
 or p_amount is null or p_amount not between 0 and 1000000000 or (p_amount=0 and p_free is not true)
 or (p_version=0 and p_reason<>'') or (p_version>0 and char_length(p_reason) not between 3 and 300)
 then return 'invalid'; end if;

 select * into old from public.purchase_revisions where seller_id=shop and submission_id=p_token;
 if found then
   if row(old.receipt_id,old.version,old.bought_on,old.kind,old.name,old.supplier,old.packs,old.pack_unit,old.pack_size100,old.amount_kopecks,old.reason)
      is distinct from row(receipt,p_version+1,p_day,p_kind,p_name,p_supplier,p_packs,p_unit,p_size,p_amount,p_reason)
   then return 'invalid'; end if;
   return 'ok';
 end if;
 select max(version) into latest from public.purchase_revisions where seller_id=shop and receipt_id=receipt;
 if latest is null and p_version<>0 then return 'missing'; end if;
 if coalesce(latest,0)<>p_version then return 'stale'; end if;
 insert into public.purchase_revisions(seller_id,receipt_id,version,submission_id,actor,bought_on,kind,name,supplier,packs,pack_unit,pack_size100,amount_kopecks,reason)
 values(shop,receipt,p_version+1,p_token,auth.uid(),p_day,p_kind,p_name,p_supplier,p_packs,p_unit,p_size,p_amount,p_reason);
 insert into public.audit_logs(user_id,action,resource,metadata)
 values(auth.uid(),case when p_version=0 then 'purchase.received' else 'purchase.corrected' end,
   'purchase:'||receipt,jsonb_build_object('version',p_version+1));
 return 'ok';
end $$;
revoke all on function public.record_purchase(uuid,uuid,integer,date,text,text,text,integer,text,bigint,bigint,boolean,text) from public,anon;
grant execute on function public.record_purchase(uuid,uuid,integer,date,text,text,text,integer,text,bigint,bigint,boolean,text) to authenticated;
