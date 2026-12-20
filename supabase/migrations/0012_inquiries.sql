-- Requests are leads. No price commitment, reservation or payment here.
create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  submission_id uuid not null,
  phone text not null check (phone ~ '^\+[0-9]{10,15}$'),
  event_date date not null,
  portions integer not null check (portions between 1 and 1000),
  budget_rub integer check (budget_rub between 1 and 10000000),
  brief text not null check (char_length(btrim(brief)) between 3 and 1000),
  created_at timestamptz not null default now(),
  unique (customer_id,submission_id)
);
create index inquiries_inbox on public.inquiries(seller_id,created_at desc);
alter table public.inquiries enable row level security;
revoke all on public.inquiries from public,anon,authenticated;
grant select on public.inquiries to authenticated;
create policy "Verified seller reads own inbox" on public.inquiries for select to authenticated
using (seller_id in (select id from public.my_application() where status='verified')
  and exists(select from public.user_roles where user_id=auth.uid() and role='seller'));

-- The server verifies the session, contact permission and rate limit before this call.
create function public.submit_inquiry(p_slug text,p_user uuid,p_token uuid,p_phone text,
  p_date date,p_portions integer,p_budget integer,p_brief text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare shop uuid; zone text;
begin
  select s.id,c.timezone into shop,zone from public.sellers s
    join public.cities c on c.id=s.city_id and c.active
    join public.user_roles r on r.user_id=s.profile_id and r.role='seller'
    where s.slug=p_slug and s.status='verified' and s.profile_id<>p_user
    for share of s,r,c;
  if shop is null or p_date < (now() at time zone zone)::date
    or (select count(distinct consent_type) from public.user_consents where user_id=p_user
      and document_version='2026-12-13' and consent_type in ('terms','personal_data')) <> 2
  then return false; end if;
  insert into public.inquiries (seller_id,customer_id,submission_id,phone,event_date,portions,budget_rub,brief)
    values(shop,p_user,p_token,p_phone,p_date,p_portions,p_budget,p_brief)
    on conflict(customer_id,submission_id) do nothing;
  return exists(select from public.inquiries where customer_id=p_user and submission_id=p_token
    and seller_id=shop and event_date=p_date and portions=p_portions and budget_rub is not distinct from p_budget
    and brief=p_brief and phone=p_phone);
end $$;
revoke all on function public.submit_inquiry(text,uuid,uuid,text,date,integer,integer,text) from public,anon,authenticated;
grant execute on function public.submit_inquiry(text,uuid,uuid,text,date,integer,integer,text) to service_role;
