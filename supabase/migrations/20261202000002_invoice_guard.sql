-- Invoice integrity enforced by the database, not only by the app:
--  * the deal, chat and group on an invoice must belong to the same organization (and the same client);
--  * after creation only two moves are possible: pending -> paid (needs a matching payment row,
--    which mark_invoice_paid() creates in the same transaction) and pending -> cancelled;
--  * amount, client, links and number never change; paid and cancelled are final.
-- Optional links may become NULL: that is what ON DELETE SET NULL does when a deal, chat or group is removed.
create or replace function public.invoices_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'a new invoice must be pending' using errcode = '23514';
    end if;
    if new.deal_id is not null and not exists (
         select 1 from public.deals d where d.id = new.deal_id and d.org_id = new.org_id and d.contact_id = new.contact_id) then
      raise exception 'the deal does not belong to this client' using errcode = '23514';
    end if;
    if new.conversation_id is not null and not exists (
         select 1 from public.conversations c where c.id = new.conversation_id and c.org_id = new.org_id and c.contact_id = new.contact_id) then
      raise exception 'the chat does not belong to this client' using errcode = '23514';
    end if;
    if new.group_id is not null and not exists (
         select 1 from public.groups g where g.id = new.group_id and g.org_id = new.org_id) then
      raise exception 'the group does not belong to this organization' using errcode = '23514';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.org_id is distinct from old.org_id or new.contact_id is distinct from old.contact_id
     or new.amount_kzt is distinct from old.amount_kzt or new.lessons is distinct from old.lessons
     or new.description is distinct from old.description or new.number is distinct from old.number
     or new.created_at is distinct from old.created_at
     or (new.created_by is distinct from old.created_by and new.created_by is not null)
     or (new.deal_id is distinct from old.deal_id and new.deal_id is not null)
     or (new.conversation_id is distinct from old.conversation_id and new.conversation_id is not null)
     or (new.group_id is distinct from old.group_id and new.group_id is not null) then
    raise exception 'invoice details cannot be changed' using errcode = '23514';
  end if;

  if new.status = old.status then
    -- no state change: only the payment link may be cleared (payment deleted)
    if (new.payment_id is distinct from old.payment_id and new.payment_id is not null)
       or new.method is distinct from old.method or new.paid_at is distinct from old.paid_at
       or new.cancelled_at is distinct from old.cancelled_at then
      raise exception 'invoice payment data cannot be changed' using errcode = '23514';
    end if;
    return new;
  end if;

  if old.status <> 'pending' then
    raise exception 'invoice is already closed' using errcode = '55000';
  end if;

  if new.status = 'paid' then
    if new.payment_id is null or new.paid_at is null or new.method is null or not exists (
         select 1 from public.payments p
          where p.id = new.payment_id and p.org_id = new.org_id
            and p.contact_id = new.contact_id and p.amount_kzt = new.amount_kzt) then
      raise exception 'a paid invoice needs a matching payment' using errcode = '23514';
    end if;
  elsif new.status = 'cancelled' then
    if new.cancelled_at is null or new.payment_id is not null then
      raise exception 'invalid cancellation' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.invoices_guard() from public, anon, authenticated;
create trigger invoices_guard before insert or update on public.invoices
  for each row execute function public.invoices_guard();

-- Same visibility check on the new row as on the old one.
drop policy invoices_update on public.invoices;
create policy invoices_update on public.invoices for update to authenticated
  using (org_id = (select public.auth_org_id()) and exists (select 1 from public.contacts c where c.id = contact_id))
  with check (org_id = (select public.auth_org_id()) and exists (select 1 from public.contacts c where c.id = contact_id));
