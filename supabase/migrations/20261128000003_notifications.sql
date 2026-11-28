-- In-app notifications: rows are created only by SECURITY DEFINER triggers.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('message', 'conversation_assigned', 'deal_assigned', 'task_assigned', 'invoice_paid')),
  title text not null default '',
  body text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

alter table public.notifications enable row level security;

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and org_id = public.auth_org_id());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) and org_id = public.auth_org_id())
  with check (user_id = (select auth.uid()) and org_id = public.auth_org_id());
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()) and org_id = public.auth_org_id());

grant select, update, delete on public.notifications to authenticated;

-- ---------------------------------------------------------------- triggers

-- a) inbound message -> assignee, or all active head/admin when unassigned
create or replace function public.notify_inbound_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_conv record;
  v_name text;
begin
  if new.direction <> 'in' then return new; end if;
  select c.id, c.org_id, c.assignee_id, c.contact_id into v_conv
    from public.conversations c where c.id = new.conversation_id;
  if not found then return new; end if;
  select full_name into v_name from public.contacts where id = v_conv.contact_id;

  if v_conv.assignee_id is not null then
    insert into public.notifications (org_id, user_id, kind, title, body, link)
    select v_conv.org_id, p.id, 'message', coalesce(v_name, ''), left(new.body, 120), '/inbox?c=' || v_conv.id
      from public.profiles p where p.id = v_conv.assignee_id and p.is_active;
  else
    insert into public.notifications (org_id, user_id, kind, title, body, link)
    select v_conv.org_id, p.id, 'message', coalesce(v_name, ''), left(new.body, 120), '/inbox?c=' || v_conv.id
      from public.profiles p
      where p.org_id = v_conv.org_id and p.is_active and p.role in ('head', 'admin');
  end if;
  return new;
end $$;

create trigger trg_notify_inbound_message after insert on public.messages
  for each row execute function public.notify_inbound_message();

-- b) conversation assigned
create or replace function public.notify_conversation_assigned() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if new.assignee_id is null or new.assignee_id is not distinct from old.assignee_id
     or new.assignee_id is not distinct from auth.uid() then
    return new;
  end if;
  select full_name into v_name from public.contacts where id = new.contact_id;
  insert into public.notifications (org_id, user_id, kind, title, body, link)
  values (new.org_id, new.assignee_id, 'conversation_assigned', coalesce(v_name, ''), new.last_message_preview, '/inbox?c=' || new.id);
  return new;
end $$;

create trigger trg_notify_conversation_assigned after update of assignee_id on public.conversations
  for each row execute function public.notify_conversation_assigned();

-- c) deal owner
create or replace function public.notify_deal_assigned() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is null or new.owner_id is not distinct from auth.uid() then return new; end if;
  if tg_op = 'UPDATE' and new.owner_id is not distinct from old.owner_id then return new; end if;
  insert into public.notifications (org_id, user_id, kind, title, link)
  values (new.org_id, new.owner_id, 'deal_assigned', new.title, '/deals/' || new.id);
  return new;
end $$;

create trigger trg_notify_deal_assigned after insert or update of owner_id on public.deals
  for each row execute function public.notify_deal_assigned();

-- d) task assignee
create or replace function public.notify_task_assigned() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee_id is null or new.assignee_id is not distinct from auth.uid() then return new; end if;
  if tg_op = 'UPDATE' and new.assignee_id is not distinct from old.assignee_id then return new; end if;
  insert into public.notifications (org_id, user_id, kind, title, link)
  values (new.org_id, new.assignee_id, 'task_assigned', new.title, '/tasks');
  return new;
end $$;

create trigger trg_notify_task_assigned after insert or update of assignee_id on public.tasks
  for each row execute function public.notify_task_assigned();

revoke execute on function public.notify_inbound_message(), public.notify_conversation_assigned(),
  public.notify_deal_assigned(), public.notify_task_assigned() from public, anon, authenticated;

alter publication supabase_realtime add table public.notifications;
