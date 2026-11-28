-- Free seats per active group, for the AI reply ("are there free places?").
-- SECURITY DEFINER on purpose: a manager may only SEE the members they own (RLS), but the
-- seat count must include every student of the organization. The function returns only
-- aggregate numbers (no student names), and only for the caller's own active organization.
create or replace function public.group_availability()
returns table (
  group_id uuid,
  group_name text,
  course_id uuid,
  course_name text,
  schedule text,
  teacher_name text,
  start_date date,
  capacity integer,
  enrolled integer,
  free_seats integer
)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, c.id, c.name, g.schedule, g.teacher_name, g.start_date, g.capacity,
         count(gm.contact_id)::integer as enrolled,
         greatest(g.capacity - count(gm.contact_id), 0)::integer as free_seats
    from public.groups g
    join public.courses c on c.id = g.course_id and c.is_active
    left join public.group_members gm on gm.group_id = g.id
   where g.org_id = public.auth_org_id()
     and g.is_active
   group by g.id, c.id
   order by c.name, g.name
$$;

revoke all on function public.group_availability() from public, anon;
grant execute on function public.group_availability() to authenticated;
