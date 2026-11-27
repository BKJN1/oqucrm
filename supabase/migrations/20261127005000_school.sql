-- Education-center module: churn-risk view, atomic "move member" function, payment-delete rollback.

-- ---------------------------------------------------------------------------
-- member_risk: rule-based churn risk per group member (security invoker -> RLS of the caller applies)
--   HIGH   : 2+ absences in the last 3 lessons OR lessons_left <= 0
--   MEDIUM : lessons_left <= 2 OR 1 absence in the last 3 lessons
--   LOW    : everything else
-- ---------------------------------------------------------------------------
create or replace view public.member_risk with (security_invoker = true) as
select
  gm.group_id,
  gm.contact_id,
  gm.org_id,
  gm.lessons_left,
  coalesce(r.absences, 0)::integer as absences_last3,
  case
    when gm.lessons_left <= 0 or coalesce(r.absences, 0) >= 2 then 'high'
    when gm.lessons_left <= 2 or coalesce(r.absences, 0) = 1 then 'medium'
    else 'low'
  end as risk
from public.group_members gm
left join lateral (
  select count(*) filter (where not l.present) as absences
  from (
    select a.present
      from public.attendance a
     where a.group_id = gm.group_id and a.contact_id = gm.contact_id
     order by a.lesson_date desc
     limit 3
  ) l
) r on true;

grant select on public.member_risk to authenticated;

-- ---------------------------------------------------------------------------
-- Move a student to another group in one transaction, keeping the lessons balance.
-- security invoker: the caller's RLS still applies (only head/admin should call it from the app).
-- ---------------------------------------------------------------------------
create or replace function public.move_group_member(p_contact uuid, p_from uuid, p_to uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_lessons integer;
begin
  select lessons_left into v_lessons from public.group_members where group_id = p_from and contact_id = p_contact;
  if not found then
    raise exception 'member not found' using errcode = 'P0002';
  end if;
  insert into public.group_members (group_id, contact_id, lessons_left)
  values (p_to, p_contact, v_lessons)
  on conflict (group_id, contact_id) do update set lessons_left = public.group_members.lessons_left + excluded.lessons_left;
  delete from public.group_members where group_id = p_from and contact_id = p_contact;
end $$;

-- ---------------------------------------------------------------------------
-- Deleting a payment takes the lessons it added back from the group balance.
-- ---------------------------------------------------------------------------
create or replace function public.revert_payment_lessons()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.group_id is not null and old.lessons_added > 0 then
    update public.group_members set lessons_left = lessons_left - old.lessons_added
     where group_id = old.group_id and contact_id = old.contact_id;
  end if;
  return old;
end $$;
create trigger payments_revert_lessons after delete on public.payments
  for each row execute function public.revert_payment_lessons();
