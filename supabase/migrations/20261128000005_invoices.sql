-- Invoices: the manager bills a client from the chat; the client pays by Kaspi and sends the receipt;
-- "Paid" records the payment (credits lessons via the payments trigger) and moves the deal to the won stage.

-- Files from Telegram (photo / document). Only the Telegram file_id is stored; the file is streamed on demand.
alter table public.messages add column attachment jsonb;

-- Where clients pay (Kaspi phone, card or bank details). Shown at the end of every invoice message.
alter table public.organizations add column payment_details text check (length(payment_details) <= 500);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  deal_id uuid references public.deals (id) on delete set null,
  group_id uuid references public.groups (id) on delete set null,
  description text not null check (length(description) between 1 and 200),
  amount_kzt integer not null check (amount_kzt > 0),
  lessons integer not null default 0 check (lessons >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  method text check (method in ('cash', 'card', 'kaspi', 'transfer')),
  payment_id uuid references public.payments (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  cancelled_at timestamptz
);
create index on public.invoices (org_id, status, created_at desc);
create index on public.invoices (contact_id);

alter table public.invoices enable row level security;
-- Same visibility as the contact (FK targets must be visible to the user).
create policy invoices_select on public.invoices for select to authenticated
  using (org_id = (select public.auth_org_id()) and exists (select 1 from public.contacts c where c.id = contact_id));
create policy invoices_insert on public.invoices for insert to authenticated
  with check (
    org_id = (select public.auth_org_id())
    and created_by = (select auth.uid())
    and status = 'pending'
    and exists (select 1 from public.contacts c where c.id = contact_id)
  );
-- Pending invoices can be paid or cancelled by anyone who sees them; a closed invoice only by head/admin.
create policy invoices_update on public.invoices for update to authenticated
  using (org_id = (select public.auth_org_id()) and (status = 'pending' or (select public.is_head_or_admin()))
         and exists (select 1 from public.contacts c where c.id = contact_id))
  with check (org_id = (select public.auth_org_id()));
create policy invoices_delete on public.invoices for delete to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_admin()));

create trigger audit_invoices after insert or update or delete on public.invoices
  for each row execute function public.write_audit();

alter publication supabase_realtime add table public.invoices;

-- "Paid" in one transaction, with the caller's rights (RLS applies to every statement):
-- payment row (lessons credited by trigger) -> invoice paid -> deal to the won stage if the caller may edit it.
create or replace function public.mark_invoice_paid(p_invoice uuid, p_method text default 'kaspi')
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v public.invoices;
  v_payment uuid;
  v_won uuid;
begin
  if p_method not in ('cash', 'card', 'kaspi', 'transfer') then
    raise exception 'invalid method' using errcode = '22023';
  end if;
  select * into v from public.invoices where id = p_invoice for update;
  if not found then raise exception 'invoice not found' using errcode = 'P0002'; end if;
  if v.status <> 'pending' then raise exception 'invoice is not pending' using errcode = '55000'; end if;

  -- Paying for a group enrols the client (the payments trigger then credits the lessons).
  if v.group_id is not null then
    insert into public.group_members (group_id, contact_id) values (v.group_id, v.contact_id)
    on conflict (group_id, contact_id) do nothing;
  end if;

  insert into public.payments (contact_id, deal_id, group_id, amount_kzt, method, lessons_added, note)
  values (v.contact_id, v.deal_id, v.group_id, v.amount_kzt, p_method,
          case when v.group_id is null then 0 else v.lessons end,
          '№' || v.number || ': ' || v.description)
  returning id into v_payment;

  -- A lead who paid becomes a student (only if the caller may edit the contact; otherwise no-op).
  update public.contacts set status = 'student' where id = v.contact_id and status = 'lead';

  update public.invoices set status = 'paid', method = p_method, payment_id = v_payment, paid_at = now()
   where id = p_invoice;

  if v.deal_id is not null then
    select id into v_won from public.pipeline_stages
     where org_id = v.org_id and is_won order by position limit 1;
    if v_won is not null then
      update public.deals set stage_id = v_won, closed_at = coalesce(closed_at, now()),
             amount_kzt = greatest(amount_kzt, v.amount_kzt)
       where id = v.deal_id and stage_id <> v_won;
    end if;
  end if;
  return v_payment;
end $$;
revoke all on function public.mark_invoice_paid(uuid, text) from public, anon;
grant execute on function public.mark_invoice_paid(uuid, text) to authenticated;

-- Tell the manager who issued the invoice that someone else marked it paid.
create or replace function public.notify_invoice_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'paid' and old.status <> 'paid' and new.created_by is not null
     and new.created_by is distinct from (select auth.uid()) then
    insert into public.notifications (org_id, user_id, kind, title, body, link)
    select new.org_id, new.created_by, 'invoice_paid',
           c.full_name, '#' || new.number || ' · ' || new.amount_kzt || ' ₸ · ' || new.description,
           '/contacts/' || new.contact_id
      from public.contacts c where c.id = new.contact_id;
  end if;
  return new;
end $$;
revoke all on function public.notify_invoice_paid() from public, anon, authenticated;
create trigger invoices_notify_paid after update of status on public.invoices
  for each row execute function public.notify_invoice_paid();
