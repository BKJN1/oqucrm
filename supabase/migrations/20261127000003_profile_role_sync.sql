-- GoTrue's admin.createUser() inserts the auth user first and writes app_metadata afterwards,
-- so the INSERT trigger (handle_new_user) does not see role/org_id yet.
-- This trigger syncs role/org_id from raw_app_meta_data (server-controlled) whenever it changes.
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
  end if;
  if v_org is not null and exists (select 1 from public.organizations where id::text = v_org) then
    update public.profiles set org_id = v_org::uuid where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_app_meta_updated
after update of raw_app_meta_data on auth.users
for each row execute function public.sync_profile_from_app_meta();

-- Backfill users that already exist (e.g. created by the seed before this fix).
update public.profiles p
   set role = (u.raw_app_meta_data ->> 'role')::public.app_role
  from auth.users u
 where u.id = p.id and (u.raw_app_meta_data ->> 'role') in ('admin', 'head', 'manager');
