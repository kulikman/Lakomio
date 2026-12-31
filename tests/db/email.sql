-- Email outbox, suppressions and RuSender webhook events.
-- Runs against a clean test database after all migrations.
begin;

do $$ begin
  assert not has_table_privilege('anon', 'public.email_outbox', 'SELECT');
  assert not has_table_privilege('authenticated', 'public.email_outbox', 'INSERT');
  assert not has_table_privilege('anon', 'public.email_suppressions', 'SELECT');
  assert not has_table_privilege('authenticated', 'public.email_webhook_events', 'SELECT');
  assert not has_function_privilege('authenticated', 'public.claim_email_outbox(integer)', 'EXECUTE');
  assert not has_function_privilege(
    'authenticated',
    'public.apply_email_webhook_event(text,text,text,text,text,timestamptz,text,text)',
    'EXECUTE'
  );
end $$;

set local role anon;
do $$ begin
  begin
    perform 1 from public.email_outbox;
    raise exception 'anon read email_outbox';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.email_suppressions;
    raise exception 'anon read email_suppressions';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
do $$ begin
  begin
    insert into public.email_outbox(template_id, recipient_email, subject, idempotency_key, provider_body)
    values ('B3', 'user@example.com', 'Test', 'auth-insert', '{"data":{}}');
    raise exception 'authenticated inserted email_outbox';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.email_suppressions(email, reason)
    values ('user@example.com', 'manual');
    raise exception 'authenticated inserted email_suppressions';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- The updated_at trigger stamps now(); disable it to simulate a crashed worker.
alter table public.email_outbox disable trigger email_outbox_set_updated_at;
set local role service_role;
do $$
declare
  claimed public.email_outbox;
  count_rows integer;
begin
  insert into public.email_outbox(id, template_id, recipient_email, subject, idempotency_key, provider_body)
  values
    ('30000000-0000-4000-8000-000000000001', 'B3', 'client@example.com', 'Test 1', 'queue-1', '{"data":{"n":1}}'),
    ('30000000-0000-4000-8000-000000000002', 'B4', 'client@example.com', 'Test 2', 'queue-2', '{"data":{"n":2}}');

  begin
    insert into public.email_outbox(template_id, recipient_email, subject, idempotency_key, provider_body)
    values ('B3', 'client@example.com', 'Duplicate', 'queue-1', '{"data":{}}');
    raise exception 'duplicate idempotency key accepted';
  exception when unique_violation then null;
  end;

  select * into claimed from public.claim_email_outbox(1);
  assert claimed.id = '30000000-0000-4000-8000-000000000001', 'first claimed out of order';
  assert claimed.status = 'sending' and claimed.attempts = 1, 'claim must mark sending and increment attempt';

  select * into claimed from public.claim_email_outbox(1);
  assert claimed.id = '30000000-0000-4000-8000-000000000002', 'second claimed out of order';
  assert claimed.attempts = 1;

  select count(*) into count_rows from public.claim_email_outbox(1);
  assert count_rows = 0, 'empty queue returned rows';

  -- A stale lock must be reclaimed and attempted again.
  update public.email_outbox
     set status = 'sending', attempts = 1, updated_at = now() - interval '20 minutes'
   where id = '30000000-0000-4000-8000-000000000001';

  select * into claimed from public.claim_email_outbox(1);
  assert claimed.id = '30000000-0000-4000-8000-000000000001', 'stale row was not reclaimed';
  assert claimed.attempts = 2, 'reclaimed row must increment attempts';
end $$;
reset role;
alter table public.email_outbox enable trigger email_outbox_set_updated_at;

set local role service_role;
do $$
declare
  updated_rows integer;
  suppressed integer;
begin
  update public.email_outbox
     set status = 'accepted', provider_email_id = 'rs-email-1', provider_recipient_id = 'rs-recipient-1'
   where id = '30000000-0000-4000-8000-000000000001';

  assert public.apply_email_webhook_event(
    'evt-delivered-1', 'email.delivered', 'rs-email-1', 'rs-recipient-1',
    'client@example.com', now()
  ), 'first delivered event must apply';
  assert not public.apply_email_webhook_event(
    'evt-delivered-1', 'email.delivered', 'rs-email-1', 'rs-recipient-1',
    'client@example.com', now()
  ), 'duplicate eventId must be ignored';
  select count(*) into updated_rows from public.email_outbox
   where id = '30000000-0000-4000-8000-000000000001' and status = 'delivered';
  assert updated_rows = 1, 'delivered event did not update outbox';

  -- Transient bounce is recorded but does not suppress the address.
  assert public.apply_email_webhook_event(
    'evt-bounce-transient', 'email.bounced', 'rs-email-2', 'rs-recipient-2',
    'transient@example.com', now(), 'transient', 'DELIVERY_MAILBOX_FULL'
  ), 'transient bounce must apply';
  select count(*) into suppressed from public.email_suppressions where email = 'transient@example.com';
  assert suppressed = 0, 'transient bounce must not suppress address';

  -- Permanent bounce suppresses the normalized address.
  assert public.apply_email_webhook_event(
    'evt-bounce-permanent', 'email.bounced', 'rs-email-3', 'rs-recipient-3',
    'Permanent@Example.com', now(), 'permanent', 'DELIVERY_MAILBOX_NOT_FOUND'
  ), 'permanent bounce must apply';
  select count(*) into suppressed from public.email_suppressions
   where email = 'permanent@example.com' and reason = 'permanent_bounce';
  assert suppressed = 1, 'permanent bounce must suppress address';

  assert public.apply_email_webhook_event(
    'evt-complaint-1', 'email.complained', 'rs-email-4', 'rs-recipient-4',
    'complaint@example.com', now()
  ), 'complaint must apply';
  select count(*) into suppressed from public.email_suppressions
   where email = 'complaint@example.com' and reason = 'complaint';
  assert suppressed = 1, 'complaint must suppress address';

  assert public.apply_email_webhook_event(
    'evt-unsubscribed-1', 'email.unsubscribed', 'rs-email-5', 'rs-recipient-5',
    'unsubscribed@example.com', now()
  ), 'unsubscribe must apply';
  select count(*) into suppressed from public.email_suppressions
   where email = 'unsubscribed@example.com' and reason = 'unsubscribed';
  assert suppressed = 1, 'unsubscribe must suppress address';

  assert public.apply_email_webhook_event(
    'evt-suppressed-1', 'email.suppressed', 'rs-email-6', 'rs-recipient-6',
    'suppressed@example.com', now(), null, 'RECIPIENT_SUPPRESSED'
  ), 'suppressed event must apply';
  select count(*) into suppressed from public.email_suppressions
   where email = 'suppressed@example.com' and reason = 'suppressed';
  assert suppressed = 1, 'suppressed event must suppress address';

  assert public.apply_email_webhook_event(
    'evt-suppressed-unsub', 'email.suppressed', 'rs-email-7', 'rs-recipient-7',
    'mailbox-unsub@example.com', now(), null, 'RECIPIENT_UNSUBSCRIBED'
  ), 'mailbox unsubscribe event must apply';
  select count(*) into suppressed from public.email_suppressions
   where email = 'mailbox-unsub@example.com' and reason = 'unsubscribed';
  assert suppressed = 1, 'mailbox unsubscribe reason must map to unsubscribed';
end $$;
reset role;

rollback;
