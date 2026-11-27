-- Security hardening (review pass). Tightens RLS so that rules enforced only in server actions
-- also hold when someone talks to PostgREST directly with their own JWT.

-- ---------------------------------------------------------------------------
-- 1) Self sign-up must not grant access to an existing organization.
--    Users created server-side (app_metadata.role set by the admin API / seed) are active at once;
--    a public sign-up joins the first org as an INACTIVE manager until an admin activates it.
--    (The very first user of an empty database still becomes the active admin.)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_role public.app_role := 'manager';
  v_active boolean := false;
begin
  select id into v_org from public.organizations
   where id::text = coalesce(new.raw_app_meta_data ->> 'org_id', '') limit 1;
  if v_org is null then
    select id into v_org from public.organizations order by created_at limit 1;
  end if;
  if v_org is null then
    insert into public.organizations (name, slug) values ('Demo Education Center', 'demo') returning id into v_org;
    v_role := 'admin';
    v_active := true;
  end if;
  -- app_metadata is writable only with the secret key (never by the user themselves).
  if (new.raw_app_meta_data ->> 'role') in ('admin', 'head', 'manager') then
    v_role := (new.raw_app_meta_data ->> 'role')::public.app_role;
    v_active := true;
  end if;
  insert into public.profiles (id, org_id, full_name, email, role, locale, is_active)
  values (
    new.id, v_org,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), 120),
    new.email, v_role,
    case when new.raw_user_meta_data ->> 'locale' in ('en', 'ru', 'kk') then new.raw_user_meta_data ->> 'locale' else 'ru' end,
    v_active
  );
  return new;
end $$;

-- GoTrue's admin.createUser() writes app_metadata after the INSERT: the first time a role appears
-- there, activate the profile too (only then, so a later app_metadata change cannot undo a deactivation).
create or replace function public.sync_profile_from_app_meta()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_role text := new.raw_app_meta_data ->> 'role';
  v_org text := new.raw_app_meta_data ->> 'org_id';
begin
  if new.raw_app_meta_data is not distinct from old.raw_app_meta_data then
    return new;
  end if;
  if v_role in ('admin', 'head', 'manager') then
    update public.profiles set role = v_role::public.app_role where id = new.id;
    if (old.raw_app_meta_data ->> 'role') is null then
      update public.profiles set is_active = true where id = new.id;
    end if;
  end if;
  if v_org is not null and exists (select 1 from public.organizations where id::text = v_org) then
    update public.profiles set org_id = v_org::uuid where id = new.id;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 2) Profile columns: role / is_active are admin-only; org_id can NEVER be changed through the API
--    (an admin could otherwise move themselves into another tenant). Server-side (auth.uid() is null:
--    secret key, SQL editor, triggers above) stays allowed.
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if new.org_id is distinct from old.org_id then
    raise exception 'organization cannot be changed' using errcode = '42501';
  end if;
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active) and not public.is_admin() then
    raise exception 'only admin can change role or active status' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Tasks: managers may only create/keep tasks assigned to themselves; links must point to visible rows.
-- ---------------------------------------------------------------------------
drop policy tasks_insert on public.tasks;
drop policy tasks_update on public.tasks;
create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin()) or assignee_id = (select auth.uid()))
    and (deal_id is null or exists (select 1 from public.deals d where d.id = deal_id))
    and (contact_id is null or exists (select 1 from public.contacts c where c.id = contact_id))
  );
create policy tasks_update on public.tasks for update to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or assignee_id = (select auth.uid()) or created_by = (select auth.uid())))
  with check (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin()) or assignee_id = (select auth.uid()))
    and (deal_id is null or exists (select 1 from public.deals d where d.id = deal_id))
    and (contact_id is null or exists (select 1 from public.contacts c where c.id = contact_id))
  );

-- ---------------------------------------------------------------------------
-- 4) Notes follow the visibility of the contact / deal they are attached to.
-- ---------------------------------------------------------------------------
drop policy notes_select on public.notes;
drop policy notes_insert on public.notes;
create policy notes_select on public.notes for select to authenticated
  using (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin())
      or (contact_id is not null and exists (select 1 from public.contacts c where c.id = contact_id))
      or (deal_id is not null and exists (select 1 from public.deals d where d.id = deal_id)))
  );
create policy notes_insert on public.notes for insert to authenticated
  with check (
    org_id = (select public.auth_org_id())
    and author_id = (select auth.uid())
    and (contact_id is null or exists (select 1 from public.contacts c where c.id = contact_id))
    and (deal_id is null or exists (select 1 from public.deals d where d.id = deal_id))
  );

-- ---------------------------------------------------------------------------
-- 5) Deals / payments / group members may only reference contacts the user can see (FKs bypass RLS).
-- ---------------------------------------------------------------------------
drop policy deals_insert on public.deals;
drop policy deals_update on public.deals;
create policy deals_insert on public.deals for insert to authenticated
  with check (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin()) or owner_id = (select auth.uid()))
    and exists (select 1 from public.contacts c where c.id = contact_id)
  );
create policy deals_update on public.deals for update to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())))
  with check (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin()) or owner_id = (select auth.uid()))
    and exists (select 1 from public.contacts c where c.id = contact_id)
  );

drop policy payments_insert on public.payments;
create policy payments_insert on public.payments for insert to authenticated
  with check (
    org_id = (select public.auth_org_id())
    and created_by = (select auth.uid())
    and exists (select 1 from public.contacts c where c.id = contact_id)
  );

-- Members: anyone may add/remove (visible contacts only), but the lessons balance is head/admin only
-- (triggers on payments/attendance are SECURITY DEFINER and keep working).
drop policy group_members_write on public.group_members;
create policy group_members_insert on public.group_members for insert to authenticated
  with check (org_id = (select public.auth_org_id()) and exists (select 1 from public.contacts c where c.id = contact_id));
create policy group_members_delete on public.group_members for delete to authenticated
  using (org_id = (select public.auth_org_id()));
create policy group_members_update on public.group_members for update to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()))
  with check (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));

-- Tags attached to a contact must be visible (same org) too.
drop policy contact_tags_all on public.contact_tags;
create policy contact_tags_all on public.contact_tags for all to authenticated
  using (exists (select 1 from public.contacts c where c.id = contact_id))
  with check (
    exists (select 1 from public.contacts c where c.id = contact_id)
    and exists (select 1 from public.tags t where t.id = tag_id)
  );

-- ---------------------------------------------------------------------------
-- 6) Conversations & messages: no assigning to others / forged senders through the API.
-- ---------------------------------------------------------------------------
drop policy conversations_insert on public.conversations;
create policy conversations_insert on public.conversations for insert to authenticated
  with check (
    org_id = (select public.auth_org_id())
    and exists (select 1 from public.contacts c where c.id = contact_id)
    and ((select public.is_head_or_admin()) or assignee_id is null or assignee_id = (select auth.uid()))
  );

drop policy messages_insert on public.messages;
drop policy messages_update on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    org_id = (select public.auth_org_id())
    and direction = 'out' and sender_id = (select auth.uid())
    and exists (select 1 from public.conversations c where c.id = conversation_id)
  );
create policy messages_update on public.messages for update to authenticated
  using (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin()) or sender_id = (select auth.uid()))
    and exists (select 1 from public.conversations c where c.id = conversation_id)
  );

-- ---------------------------------------------------------------------------
-- 7) AI insights: a manager sees only insights about visible conversations/contacts, their own calls,
--    and NLQ mappings (contain no customer data). The per-org hourly quota is counted by a definer function.
-- ---------------------------------------------------------------------------
drop policy ai_select on public.ai_insights;
drop policy ai_insert on public.ai_insights;
create policy ai_select on public.ai_insights for select to authenticated
  using (
    org_id = (select public.auth_org_id())
    and ((select public.is_head_or_admin())
      or created_by = (select auth.uid())
      or kind = 'nlq'
      or (conversation_id is not null and exists (select 1 from public.conversations c where c.id = conversation_id))
      or (contact_id is not null and exists (select 1 from public.contacts c where c.id = contact_id)))
  );
create policy ai_insert on public.ai_insights for insert to authenticated
  with check (org_id = (select public.auth_org_id()) and created_by = (select auth.uid()));

create or replace function public.ai_calls_last_hour()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.ai_insights
   where org_id = (select public.auth_org_id()) and created_at >= now() - interval '1 hour'
$$;

-- ---------------------------------------------------------------------------
-- 8) Function privileges: nothing in public is callable by the anonymous role.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon;
