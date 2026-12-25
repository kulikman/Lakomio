-- 0017_buyer_account.sql
-- Buyer account: safe read projections of own requests and history, a list index,
-- and server-side in-app notifications for request/stage events.

create index if not exists inquiries_customer_recent
  on public.inquiries (customer_id, created_at desc, id);

create function public.my_inquiries()
returns table (
  id uuid,
  seller_slug text,
  seller_display_name text,
  event_date date,
  portions integer,
  budget_rub integer,
  brief text,
  stage public.work_status,
  price_kopecks bigint,
  terms text,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, s.slug, s.display_name, i.event_date, i.portions, i.budget_rub, i.brief,
    i.stage, i.price_kopecks, i.terms, i.created_at
  from public.inquiries i
  join public.sellers s on s.id = i.seller_id
  where i.customer_id = auth.uid()
  order by i.created_at desc, i.id;
$$;

create function public.my_inquiry_events(p_id uuid)
returns table (
  id bigint,
  stage public.work_status,
  price_kopecks bigint,
  note text,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.stage, e.price_kopecks,
    case when e.stage in ('quoted', 'declined', 'cancelled') then e.note else null end,
    e.created_at
  from public.order_events e
  join public.inquiries i on i.id = e.inquiry_id
  where e.inquiry_id = p_id and i.customer_id = auth.uid()
  order by e.id;
$$;

revoke all on function public.my_inquiries() from public, anon;
grant execute on function public.my_inquiries() to authenticated;
revoke all on function public.my_inquiry_events(uuid) from public, anon;
grant execute on function public.my_inquiry_events(uuid) to authenticated;

-- In-app notifications are written only by the server (triggers or service role).
-- The notifications table has RLS and no client INSERT policy.
create function public.notify_new_inquiry()
returns trigger language plpgsql security definer set search_path = '' as $$
declare recipient uuid;
begin
  select s.profile_id into recipient from public.sellers s where s.id = new.seller_id;
  if recipient is not null then
    insert into public.notifications (user_id, title, body, href, kind)
    values (
      recipient,
      'Новый запрос на ' || to_char(new.event_date, 'DD.MM.YYYY'),
      null,
      '/seller/cabinet?tab=orders',
      'info'
    );
  end if;
  return new;
end;
$$;
revoke all on function public.notify_new_inquiry() from public, anon, authenticated;
create trigger inquiries_notify_seller
  after insert on public.inquiries
  for each row execute function public.notify_new_inquiry();

create function public.notify_order_stage()
returns trigger language plpgsql security definer set search_path = '' as $$
declare recipient uuid; title text; kind text;
begin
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
revoke all on function public.notify_order_stage() from public, anon, authenticated;
create trigger order_events_notify_buyer
  after insert on public.order_events
  for each row execute function public.notify_order_stage();
