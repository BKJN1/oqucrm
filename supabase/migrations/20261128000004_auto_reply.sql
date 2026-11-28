-- AI auto-reply: the admin chooses when the AI answers Telegram clients by itself
-- (off / only inside time windows such as night or lunch / always).

alter table public.organizations
  add column auto_reply_mode text not null default 'off' check (auto_reply_mode in ('off', 'schedule', 'always'));

create table public.auto_reply_windows (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  label text not null check (length(label) between 1 and 60),
  days smallint[] not null default '{1,2,3,4,5,6,7}' check (days <@ '{1,2,3,4,5,6,7}' and cardinality(days) > 0), -- ISO: 1 = Monday
  start_time time not null,
  end_time time not null check (end_time <> start_time), -- end < start means the window crosses midnight
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.auto_reply_windows (org_id);

alter table public.auto_reply_windows enable row level security;
create policy auto_reply_windows_select on public.auto_reply_windows for select to authenticated
  using (org_id = (select public.auth_org_id()));
create policy auto_reply_windows_insert on public.auto_reply_windows for insert to authenticated
  with check (org_id = (select public.auth_org_id()) and (select public.is_admin()));
create policy auto_reply_windows_update on public.auto_reply_windows for update to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_admin()))
  with check (org_id = (select public.auth_org_id()));
create policy auto_reply_windows_delete on public.auto_reply_windows for delete to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_admin()));

-- Messages written by the AI without a manager.
alter table public.messages add column is_auto boolean not null default false;

-- Is auto-reply on for this org right now (Asia/Almaty)? A window that ends before it starts
-- (18:00-08:00) crosses midnight: its early-morning part belongs to the previous day's window.
create or replace function public.auto_reply_active(p_org uuid, p_at timestamptz default now())
returns boolean language sql stable security definer set search_path = '' as $$
  with o as (select auto_reply_mode as mode from public.organizations where id = p_org),
       l as (select (p_at at time zone 'Asia/Almaty') as ts)
  select case (select mode from o)
    when 'always' then true
    when 'schedule' then exists (
      select 1 from public.auto_reply_windows w, l
       where w.org_id = p_org and w.is_active and (
             (w.start_time < w.end_time and extract(isodow from l.ts)::smallint = any (w.days)
                and l.ts::time >= w.start_time and l.ts::time < w.end_time)
          or (w.start_time > w.end_time and extract(isodow from l.ts)::smallint = any (w.days)
                and l.ts::time >= w.start_time)
          or (w.start_time > w.end_time and extract(isodow from (l.ts - interval '1 day'))::smallint = any (w.days)
                and l.ts::time < w.end_time)))
    else false end
$$;
revoke all on function public.auto_reply_active(uuid, timestamptz) from public, anon;
grant execute on function public.auto_reply_active(uuid, timestamptz) to authenticated, service_role;

-- Seat availability for one org, for server code running with the secret key (no auth.uid()).
create or replace function public.group_availability_for(p_org uuid)
returns table (group_id uuid, group_name text, course_id uuid, course_name text, schedule text, teacher_name text, start_date date, capacity integer, enrolled integer, free_seats integer)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, c.id, c.name, g.schedule, g.teacher_name, g.start_date, g.capacity,
         count(gm.contact_id)::integer, greatest(g.capacity - count(gm.contact_id), 0)::integer
    from public.groups g join public.courses c on c.id = g.course_id and c.is_active
    left join public.group_members gm on gm.group_id = g.id
   where g.org_id = p_org and g.is_active
   group by g.id, c.id order by c.name, g.name $$;
revoke all on function public.group_availability_for(uuid) from public, anon, authenticated;
grant execute on function public.group_availability_for(uuid) to service_role;

-- Audit changes like every other settings table.
create trigger audit_auto_reply_windows after insert or update or delete on public.auto_reply_windows
  for each row execute function public.write_audit();
