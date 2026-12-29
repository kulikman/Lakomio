-- Local MAX transport. Dialogue identity is a private bearer capability held by the simulator.
create table private.max_sim_links (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null unique references public.sellers on delete cascade,
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  mailbox uuid unique,
  active boolean not null default false check (not active or mailbox is not null)
);
create table private.max_sim_messages (
  order_id uuid primary key references public.inquiries on delete cascade,
  link_id uuid not null references private.max_sim_links on delete cascade,
  event_date date not null,
  created_at timestamptz not null default now()
);
create index max_sim_messages_dialog on private.max_sim_messages(link_id,created_at desc,order_id);
alter table private.max_sim_links enable row level security;
alter table private.max_sim_messages enable row level security;
revoke all on private.max_sim_links, private.max_sim_messages from public, anon, authenticated, service_role;

create function public.seller_max_simulation(p_action text default 'status', p_attempt uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare shop uuid:=private.current_workshop_id(); link private.max_sim_links; state text;
begin
  if shop is null then return null; end if;
  if p_action <> 'status' then
    perform 1 from public.sellers where id=shop for update;
    select * into link from private.max_sim_links where seller_id=shop for update;
    case p_action
      when 'start' then
        if not link.active and link.expires_at <= now() then
          delete from private.max_sim_links where id=link.id;
          link:=null;
        end if;
        if link.id is null then
          insert into private.max_sim_links(seller_id) values(shop) returning * into link;
        end if;
      when 'confirm' then
        if p_attempt is distinct from link.id or link.mailbox is null or (not link.active and link.expires_at<=now())
          then return null; end if;
        update private.max_sim_links set active=true where id=link.id returning * into link;
      when 'disconnect' then
        if link.id is null or p_attempt is distinct from link.id then return null; end if;
        delete from private.max_sim_links where id=link.id;
        link:=null;
      else return null;
    end case;
  else
    select * into link from private.max_sim_links where seller_id=shop;
  end if;
  state:=case when link.id is null then 'off' when link.active then 'active'
    when link.expires_at<=now() then 'expired' when link.mailbox is null then 'pending' else 'claimed' end;
  return jsonb_build_object('state',state,'attempt',link.id,'dialog_label',right(link.mailbox::text,8));
end $$;
revoke all on function public.seller_max_simulation(text,uuid) from public,anon;
grant execute on function public.seller_max_simulation(text,uuid) to authenticated;

create function public.claim_max_sim_dialog(p_attempt uuid,p_mailbox uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if p_mailbox is null then return false; end if;
  update private.max_sim_links set mailbox=null
    where mailbox=p_mailbox and not active and expires_at<=now();
  update private.max_sim_links l set mailbox=p_mailbox from public.sellers s
    where l.id=p_attempt and l.seller_id=s.id and public.workshop_id(s.profile_id)=s.id
    and not l.active and l.expires_at>now() and (l.mailbox is null or l.mailbox=p_mailbox);
  return found;
exception when unique_violation then return false;
end $$;

create function public.max_sim_messages(p_mailbox uuid) returns table(order_id uuid,event_date date)
language sql stable security definer set search_path='' as $$
  select m.order_id,m.event_date from private.max_sim_messages m
  join private.max_sim_links l on l.id=m.link_id
  join public.sellers s on s.id=l.seller_id and public.workshop_id(s.profile_id)=s.id
  where l.mailbox=p_mailbox and l.active order by m.created_at desc,m.order_id;
$$;
revoke all on function public.claim_max_sim_dialog(uuid,uuid),public.max_sim_messages(uuid) from public,anon,authenticated;
grant execute on function public.claim_max_sim_dialog(uuid,uuid),public.max_sim_messages(uuid) to service_role;

-- The existing AFTER INSERT trigger already excludes manual orders. Both notifications
-- commit with the order; replaying the buyer's submission does not insert a new inquiry.
create or replace function public.notify_new_inquiry()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; dialog uuid;
begin
  select s.profile_id into recipient from public.sellers s where s.id=new.seller_id;
  if recipient is not null then
    insert into public.notifications(user_id,title,body,href,kind)
    values(recipient,'Новый запрос на '||to_char(new.event_date,'DD.MM.YYYY'),null,
      '/seller/cabinet?tab=orders&order='||new.id,'info');
    select id into dialog from private.max_sim_links where seller_id=new.seller_id and active for share;
    if dialog is not null and public.workshop_id(recipient)=new.seller_id then
      insert into private.max_sim_messages(order_id,link_id,event_date) values(new.id,dialog,new.event_date);
    end if;
  end if;
  return new;
end $$;
