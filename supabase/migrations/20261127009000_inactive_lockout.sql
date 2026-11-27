-- Inactive profiles (self sign-ups waiting for admin activation, deactivated staff) must see NOTHING.
-- Every RLS policy is scoped by auth_org_id(), so returning NULL for inactive users locks them out
-- everywhere (and column defaults org_id = auth_org_id() make their inserts fail too).
create or replace function public.auth_org_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select org_id from public.profiles where id = (select auth.uid()) and is_active
$$;
