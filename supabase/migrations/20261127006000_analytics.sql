-- Analytics: dashboard stats + predefined safe query functions for the AI analytics feature.
-- All functions are SECURITY INVOKER, so RLS applies: managers only aggregate over their own
-- contacts/deals/tasks, head/admin over the whole organization.
-- Day boundaries use the Asia/Almaty time zone. Ranges are inclusive: [p_from, p_to].

-- ---------------------------------------------------------------------------
-- dashboard_stats(p_from, p_to) -> json
-- {
--   new_leads: int,                       contacts created in range
--   deals_created: int, deals_won: int,
--   conversion_rate: number,              % of deals created in range that are now in a "won" stage
--   revenue: int,                         sum of payments.amount_kzt paid in range
--   trials_booked: int,                   deals with trial_at in range
--   avg_deal_amount: int,                 average amount of deals created in range
--   overdue_tasks: int, unread_conversations: int,   (current state, not range based)
--   deals_by_stage: [{stage_id, code, name, position, count, sum}],   deals created in range
--   leads_by_source: [{source, count}],
--   revenue_by_course: [{course_id, course, revenue}],
--   leads_per_day: [{day: 'YYYY-MM-DD', count}],
--   top_managers: [{owner_id, name, won, revenue}]     won deals closed in range (RLS: a manager sees only self)
-- }
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_stats(p_from date, p_to date)
returns json
language sql stable security invoker set search_path = '' as $$
  with
  r as (
    select (p_from::timestamp at time zone 'Asia/Almaty') as t_from,
           ((p_to + 1)::timestamp at time zone 'Asia/Almaty') as t_to
  ),
  deals_in as (
    select d.id, d.stage_id, d.amount_kzt, s.is_won
      from public.deals d
      join public.pipeline_stages s on s.id = d.stage_id, r
     where d.created_at >= r.t_from and d.created_at < r.t_to
  )
  select json_build_object(
    'new_leads', (select count(*) from public.contacts c, r where c.created_at >= r.t_from and c.created_at < r.t_to),
    'deals_created', (select count(*) from deals_in),
    'deals_won', (select count(*) from deals_in where is_won),
    'conversion_rate', (select coalesce(round(100.0 * count(*) filter (where is_won) / nullif(count(*), 0), 1), 0) from deals_in),
    'revenue', (select coalesce(sum(p.amount_kzt), 0) from public.payments p, r where p.paid_at >= r.t_from and p.paid_at < r.t_to),
    'trials_booked', (select count(*) from public.deals d, r where d.trial_at >= r.t_from and d.trial_at < r.t_to),
    'avg_deal_amount', (select coalesce(round(avg(amount_kzt)), 0) from deals_in),
    'overdue_tasks', (select count(*) from public.tasks where not done and due_at < now()),
    'unread_conversations', (select count(*) from public.conversations where unread_count > 0),
    'deals_by_stage', (
      select coalesce(json_agg(x order by x.position), '[]'::json) from (
        select s.id as stage_id, s.code, s.name, s.position,
               count(di.id) as count, coalesce(sum(di.amount_kzt), 0) as sum
          from public.pipeline_stages s left join deals_in di on di.stage_id = s.id
         group by s.id) x),
    'leads_by_source', (
      select coalesce(json_agg(x order by x.count desc), '[]'::json) from (
        select c.source, count(*) as count from public.contacts c, r
         where c.created_at >= r.t_from and c.created_at < r.t_to group by c.source) x),
    'revenue_by_course', (
      select coalesce(json_agg(x order by x.revenue desc), '[]'::json) from (
        select co.id as course_id, co.name as course, sum(p.amount_kzt) as revenue
          from public.payments p
          left join public.deals d on d.id = p.deal_id
          left join public.groups g on g.id = p.group_id
          join public.courses co on co.id = coalesce(d.course_id, g.course_id), r
         where p.paid_at >= r.t_from and p.paid_at < r.t_to
         group by co.id) x),
    'leads_per_day', (
      select coalesce(json_agg(x order by x.day), '[]'::json) from (
        select to_char(g.day, 'YYYY-MM-DD') as day,
               (select count(*) from public.contacts c
                 where (c.created_at at time zone 'Asia/Almaty')::date = g.day::date) as count
          from generate_series(p_from, p_to, interval '1 day') as g(day)) x),
    'top_managers', (
      select coalesce(json_agg(x order by x.won desc, x.revenue desc), '[]'::json) from (
        select pr.id as owner_id, pr.full_name as name, count(d.id) as won, coalesce(sum(d.amount_kzt), 0) as revenue
          from public.deals d
          join public.pipeline_stages s on s.id = d.stage_id and s.is_won
          join public.profiles pr on pr.id = d.owner_id, r
         where coalesce(d.closed_at, d.updated_at) >= r.t_from and coalesce(d.closed_at, d.updated_at) < r.t_to
         group by pr.id limit 10) x)
  )
$$;

-- ---------------------------------------------------------------------------
-- Predefined safe queries for AI analytics (the AI picks one by id; it never writes SQL).
-- ---------------------------------------------------------------------------

-- analytics_count_trials -> {"count": int}
create or replace function public.analytics_count_trials(p_from date, p_to date)
returns json language sql stable security invoker set search_path = '' as $$
  select json_build_object('count', count(*))
    from public.deals d
   where d.trial_at >= (p_from::timestamp at time zone 'Asia/Almaty')
     and d.trial_at < ((p_to + 1)::timestamp at time zone 'Asia/Almaty')
$$;

-- analytics_new_leads -> {"count": int, "by_source": [{"source": text, "count": int}]}
create or replace function public.analytics_new_leads(p_from date, p_to date)
returns json language sql stable security invoker set search_path = '' as $$
  with c as (
    select source from public.contacts
     where created_at >= (p_from::timestamp at time zone 'Asia/Almaty')
       and created_at < ((p_to + 1)::timestamp at time zone 'Asia/Almaty'))
  select json_build_object(
    'count', (select count(*) from c),
    'by_source', (select coalesce(json_agg(x order by x.count desc), '[]'::json)
                    from (select source, count(*) as count from c group by source) x))
$$;

-- analytics_conversion -> {"deals": int, "won": int, "rate_percent": number}
create or replace function public.analytics_conversion(p_from date, p_to date)
returns json language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'deals', count(*),
    'won', count(*) filter (where s.is_won),
    'rate_percent', coalesce(round(100.0 * count(*) filter (where s.is_won) / nullif(count(*), 0), 1), 0))
    from public.deals d join public.pipeline_stages s on s.id = d.stage_id
   where d.created_at >= (p_from::timestamp at time zone 'Asia/Almaty')
     and d.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Almaty')
$$;

-- analytics_revenue_by_course -> {"total": int, "courses": [{"course": text, "revenue": int}]}
create or replace function public.analytics_revenue_by_course(p_from date, p_to date)
returns json language sql stable security invoker set search_path = '' as $$
  with x as (
    select co.name as course, sum(p.amount_kzt)::bigint as revenue
      from public.payments p
      left join public.deals d on d.id = p.deal_id
      left join public.groups g on g.id = p.group_id
      join public.courses co on co.id = coalesce(d.course_id, g.course_id)
     where p.paid_at >= (p_from::timestamp at time zone 'Asia/Almaty')
       and p.paid_at < ((p_to + 1)::timestamp at time zone 'Asia/Almaty')
     group by co.name)
  select json_build_object(
    'total', (select coalesce(sum(revenue), 0) from x),
    'courses', (select coalesce(json_agg(x order by x.revenue desc), '[]'::json) from x))
$$;

-- analytics_churn_list -> {"count": int, "members": [{"contact_id", "name", "group", "lessons_left": int, "absences_30d": int}]}
-- A member is at risk when lessons_left <= 0 or has 2+ absences in the last 30 days.
create or replace function public.analytics_churn_list()
returns json language sql stable security invoker set search_path = '' as $$
  with m as (
    select c.id as contact_id, c.full_name as name, g.name as "group", gm.lessons_left,
           (select count(*) from public.attendance a
             where a.group_id = gm.group_id and a.contact_id = gm.contact_id
               and not a.present and a.lesson_date >= current_date - 30) as absences_30d
      from public.group_members gm
      join public.contacts c on c.id = gm.contact_id
      join public.groups g on g.id = gm.group_id)
  select json_build_object(
    'count', (select count(*) from m where lessons_left <= 0 or absences_30d >= 2),
    'members', (select coalesce(json_agg(x order by x.lessons_left, x.absences_30d desc), '[]'::json)
                  from (select * from m where lessons_left <= 0 or absences_30d >= 2 limit 50) x))
$$;

grant execute on function public.dashboard_stats(date, date), public.analytics_count_trials(date, date),
  public.analytics_new_leads(date, date), public.analytics_conversion(date, date),
  public.analytics_revenue_by_course(date, date), public.analytics_churn_list() to authenticated;
