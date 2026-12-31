-- Transactional email outbox, suppressions and RuSender webhook events.
-- All access is server-only: client roles have no rights and no policies.

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  template_id text not null check (template_id ~ '^[A-D][0-9]{1,2}$'),
  recipient_email text not null,
  recipient_name text,
  subject text not null,
  idempotency_key text not null unique check (idempotency_key ~ '^[A-Za-z0-9._:-]{1,64}$'),
  provider_body text not null,
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'accepted', 'delivered', 'bounced', 'failed', 'suppressed')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_email_id text,
  provider_recipient_id text,
  quota_remaining integer,
  last_error_code text,
  last_error_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz
);

create index email_outbox_queue_idx
  on public.email_outbox (status, next_attempt_at)
  where status = 'queued';
create index email_outbox_provider_email_idx
  on public.email_outbox (provider_email_id)
  where provider_email_id is not null;
create index email_outbox_user_idx on public.email_outbox (user_id, created_at desc);

create trigger email_outbox_set_updated_at
  before update on public.email_outbox
  for each row execute function public.set_updated_at();

alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from public, anon, authenticated;
create policy "Service role manages email outbox"
  on public.email_outbox for all to service_role using (true) with check (true);

create table public.email_suppressions (
  email text primary key check (email = lower(email)),
  reason text not null
    check (reason in ('permanent_bounce', 'complaint', 'unsubscribed', 'suppressed', 'manual')),
  provider_event_id text,
  created_at timestamptz not null default now()
);

alter table public.email_suppressions enable row level security;
revoke all on public.email_suppressions from public, anon, authenticated;
create policy "Service role manages email suppressions"
  on public.email_suppressions for all to service_role using (true) with check (true);

create table public.email_webhook_events (
  event_id text primary key,
  trigger text not null,
  provider_email_id text,
  provider_recipient_id text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);

alter table public.email_webhook_events enable row level security;
revoke all on public.email_webhook_events from public, anon, authenticated;
create policy "Service role records email webhook events"
  on public.email_webhook_events for all to service_role using (true) with check (true);

create function public.claim_email_outbox(p_limit integer default 10)
returns setof public.email_outbox
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed public.email_outbox;
begin
  -- Workers that crashed while sending must return to the queue.
  update public.email_outbox
     set status = 'queued',
         last_error_code = 'STALE_LOCK',
         last_error_at = now(),
         updated_at = now()
   where status = 'sending'
     and updated_at < now() - interval '10 minutes';

  for claimed in
    with picked as (
      select o.id
        from public.email_outbox o
       where o.status = 'queued'
         and o.next_attempt_at <= now()
       order by o.created_at
       limit least(greatest(coalesce(p_limit, 10), 0), 50)
       for update skip locked
    )
    update public.email_outbox o
       set status = 'sending',
           attempts = o.attempts + 1,
           updated_at = now()
      from picked
     where o.id = picked.id
    returning o.*
  loop
    return next claimed;
  end loop;
  return;
end $$;

revoke all on function public.claim_email_outbox(integer) from public, anon, authenticated;
grant execute on function public.claim_email_outbox(integer) to service_role;

create function public.apply_email_webhook_event(
  p_event_id text,
  p_trigger text,
  p_provider_email_id text,
  p_provider_recipient_id text,
  p_recipient_email text,
  p_occurred_at timestamptz,
  p_bounce_type text default null,
  p_reason_code text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted integer;
  normalized_email text := lower(nullif(btrim(p_recipient_email), ''));
  error_code text := coalesce(nullif(btrim(p_reason_code), ''), 'PROVIDER_EVENT');
begin
  insert into public.email_webhook_events(
    event_id, trigger, provider_email_id, provider_recipient_id, occurred_at
  )
  values (p_event_id, p_trigger, p_provider_email_id, p_provider_recipient_id, p_occurred_at)
  on conflict (event_id) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then
    return false;
  end if;

  if p_trigger = 'email.delivered' then
    update public.email_outbox
       set status = 'delivered',
           delivered_at = p_occurred_at,
           updated_at = now()
     where provider_email_id = p_provider_email_id
       and (provider_recipient_id is null or provider_recipient_id = p_provider_recipient_id)
       and status in ('accepted', 'delivered');
  elsif p_trigger = 'email.bounced' then
    update public.email_outbox
       set status = 'bounced',
           last_error_code = error_code,
           last_error_at = now(),
           updated_at = now()
     where provider_email_id = p_provider_email_id
       and (provider_recipient_id is null or provider_recipient_id = p_provider_recipient_id)
       and status in ('accepted', 'delivered', 'bounced');
    if p_bounce_type = 'permanent' and normalized_email is not null then
      insert into public.email_suppressions(email, reason, provider_event_id)
      values (normalized_email, 'permanent_bounce', p_event_id)
      on conflict (email) do nothing;
    end if;
  elsif p_trigger = 'email.failed' then
    update public.email_outbox
       set status = 'failed',
           last_error_code = error_code,
           last_error_at = now(),
           updated_at = now()
     where provider_email_id = p_provider_email_id
       and (provider_recipient_id is null or provider_recipient_id = p_provider_recipient_id)
       and status in ('accepted', 'delivered', 'failed');
  elsif p_trigger = 'email.suppressed' then
    update public.email_outbox
       set status = 'suppressed',
           last_error_code = error_code,
           last_error_at = now(),
           updated_at = now()
     where provider_email_id = p_provider_email_id
       and (provider_recipient_id is null or provider_recipient_id = p_provider_recipient_id)
       and status in ('accepted', 'delivered', 'suppressed');
    if normalized_email is not null then
      insert into public.email_suppressions(email, reason, provider_event_id)
      values (
        normalized_email,
        case when p_reason_code = 'RECIPIENT_UNSUBSCRIBED' then 'unsubscribed' else 'suppressed' end,
        p_event_id
      )
      on conflict (email) do nothing;
    end if;
  elsif p_trigger = 'email.unsubscribed' then
    if normalized_email is not null then
      insert into public.email_suppressions(email, reason, provider_event_id)
      values (normalized_email, 'unsubscribed', p_event_id)
      on conflict (email) do nothing;
    end if;
  elsif p_trigger = 'email.complained' then
    if normalized_email is not null then
      insert into public.email_suppressions(email, reason, provider_event_id)
      values (normalized_email, 'complaint', p_event_id)
      on conflict (email) do nothing;
    end if;
  end if;

  return true;
end $$;

revoke all on function public.apply_email_webhook_event(
  text, text, text, text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.apply_email_webhook_event(
  text, text, text, text, text, timestamptz, text, text
) to service_role;
