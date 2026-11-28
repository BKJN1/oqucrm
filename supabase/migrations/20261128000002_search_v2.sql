-- Search v2: groups by schedule / weekday words, chat messages, tasks, notes.
-- Same signature as before; security invoker keeps RLS in force.
-- Entities: contact, deal, course, group, message (id = conversation id), task,
--           note_contact (id = contact id), note_deal (id = deal id).
create or replace function public.search_all(q text, per_type integer default 5)
returns table (entity text, id uuid, title text, subtitle text, score real)
language sql stable security invoker set search_path = '' as $$
  with term as (select lower(trim(q)) as t),
  -- weekday words (ru / kk / en, stems) -> abbreviations a schedule may contain (seeds store "Пн/Ср 18:00")
  days(stem, abbrs) as (values
    ('понедельник', array['пн','mon']), ('дүйсенбі', array['пн','mon']), ('monday', array['пн','mon']),
    ('вторник', array['вт','tue']), ('сейсенбі', array['вт','tue']), ('tuesday', array['вт','tue']),
    ('среда', array['ср','wed']), ('сәрсенбі', array['ср','wed']), ('wednesday', array['ср','wed']),
    ('четверг', array['чт','thu']), ('бейсенбі', array['чт','thu']), ('thursday', array['чт','thu']),
    ('пятница', array['пт','fri']), ('жұма', array['пт','fri']), ('friday', array['пт','fri']),
    ('суббота', array['сб','sat']), ('сенбі', array['сб','sat']), ('saturday', array['сб','sat']),
    ('воскресенье', array['вс','sun']), ('жексенбі', array['вс','sun']), ('sunday', array['вс','sun'])),
  dayabbrs as (
    select distinct unnest(d.abbrs) as a
      from days d, term
     where length(term.t) >= 3 and (d.stem like term.t || '%' or term.t like d.stem || '%'))
  (select 'contact', c.id, c.full_name, concat_ws(' · ', c.phone, c.email, c.telegram_username),
          greatest(extensions.word_similarity((select t from term), lower(c.full_name)), 0)::real
     from public.contacts c, term
    where length(term.t) > 0 and (
          lower(c.full_name) like '%' || term.t || '%' or lower(coalesce(c.phone, '')) like '%' || term.t || '%'
       or lower(coalesce(c.email, '')) like '%' || term.t || '%' or lower(coalesce(c.telegram_username, '')) like '%' || term.t || '%'
       or extensions.word_similarity(term.t, lower(c.full_name)) > 0.4)
    order by 5 desc, c.full_name limit per_type)
  union all
  (select 'deal', d.id, d.title, concat_ws(' · ', ct.full_name, d.amount_kzt::text || ' ₸'),
          greatest(extensions.word_similarity((select t from term), lower(d.title)), 0)::real
     from public.deals d join public.contacts ct on ct.id = d.contact_id, term
    where length(term.t) > 0 and (lower(d.title) like '%' || term.t || '%' or lower(ct.full_name) like '%' || term.t || '%'
       or extensions.word_similarity(term.t, lower(d.title)) > 0.4)
    order by 5 desc, d.title limit per_type)
  union all
  (select 'course', co.id, co.name, concat_ws(' · ', co.level, co.price_kzt::text || ' ₸'),
          greatest(extensions.word_similarity((select t from term), lower(co.name)), 0)::real
     from public.courses co, term
    where length(term.t) > 0 and (lower(co.name) like '%' || term.t || '%' or extensions.word_similarity(term.t, lower(co.name)) > 0.4)
    order by 5 desc, co.name limit per_type)
  union all
  (select 'group', g.id, g.name, concat_ws(' · ', g.teacher_name, g.schedule),
          greatest(extensions.word_similarity((select t from term), lower(g.name)),
                   case when exists (select 1 from dayabbrs da where lower(coalesce(g.schedule, '')) like '%' || da.a || '%') then 0.6 else 0 end,
                   case when lower(coalesce(g.schedule, '')) like '%' || (select t from term) || '%' then 0.5 else 0 end)::real
     from public.groups g, term
    where length(term.t) > 0 and (lower(g.name) like '%' || term.t || '%' or lower(coalesce(g.teacher_name, '')) like '%' || term.t || '%'
       or lower(coalesce(g.schedule, '')) like '%' || term.t || '%'
       or exists (select 1 from dayabbrs da where lower(coalesce(g.schedule, '')) like '%' || da.a || '%')
       or extensions.word_similarity(term.t, lower(g.name)) > 0.4)
    order by 5 desc, g.name limit per_type)
  union all
  (select 'message', m.conversation_id, ct.full_name,
          substr(m.body, greatest(position(term.t in lower(m.body)) - 30, 1), 120),
          greatest(extensions.word_similarity(term.t, lower(m.body)), 0.3)::real
     from public.messages m
     join public.conversations cv on cv.id = m.conversation_id
     join public.contacts ct on ct.id = cv.contact_id, term
    where length(term.t) > 1 and lower(m.body) like '%' || term.t || '%'
    order by 5 desc, m.created_at desc limit per_type)
  union all
  (select 'task', tk.id, tk.title, concat_ws(' · ', case when tk.done then null else tk.due_at::date::text end, left(tk.description, 80)),
          greatest(extensions.word_similarity(term.t, lower(tk.title)), 0.3)::real
     from public.tasks tk, term
    where length(term.t) > 0 and (lower(tk.title) like '%' || term.t || '%' or lower(coalesce(tk.description, '')) like '%' || term.t || '%')
    order by 5 desc, tk.created_at desc limit per_type)
  union all
  (select 'note_contact', n.contact_id, ct.full_name,
          substr(n.body, greatest(position(term.t in lower(n.body)) - 30, 1), 120),
          greatest(extensions.word_similarity(term.t, lower(n.body)), 0.3)::real
     from public.notes n join public.contacts ct on ct.id = n.contact_id, term
    where length(term.t) > 0 and n.contact_id is not null and lower(n.body) like '%' || term.t || '%'
    order by 5 desc, n.created_at desc limit per_type)
  union all
  (select 'note_deal', n.deal_id, d.title,
          substr(n.body, greatest(position(term.t in lower(n.body)) - 30, 1), 120),
          greatest(extensions.word_similarity(term.t, lower(n.body)), 0.3)::real
     from public.notes n join public.deals d on d.id = n.deal_id, term
    where length(term.t) > 0 and n.contact_id is null and n.deal_id is not null and lower(n.body) like '%' || term.t || '%'
    order by 5 desc, n.created_at desc limit per_type)
$$;
