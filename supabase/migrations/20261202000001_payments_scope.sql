-- Payments scope: a manager sees only payments of contacts they can see (their own),
-- so the dashboard revenue, Payments page and CSV export show a manager's own numbers.
-- Head and admin keep the whole organization. SECURITY INVOKER analytics functions follow automatically.
drop policy payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated
  using (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin()) or exists (select 1 from public.contacts c where c.id = contact_id))
  );
