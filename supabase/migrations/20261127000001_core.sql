-- OquCRM core schema: organizations, users/roles, CRM entities, inbox, education entities,
-- RLS, audit log, global search, realtime.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'head', 'manager');

-- ---------------------------------------------------------------------------
-- Organizations & profiles
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  telegram_bot_username text,
  default_locale text not null default 'ru' check (default_locale in ('en', 'ru', 'kk')),
  ai_profile text, -- free-text description of the center (courses, prices, address) for AI prompts
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  role public.app_role not null default 'manager',
  locale text not null default 'ru' check (locale in ('en', 'ru', 'kk')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.profiles (org_id);

-- Helper functions. SECURITY DEFINER so they bypass RLS on profiles (avoids policy recursion).
create or replace function public.auth_org_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select org_id from public.profiles where id = (select auth.uid())
$$;

create or replace function public.auth_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and is_active
$$;

create or replace function public.is_head_or_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('admin', 'head') from public.profiles where id = (select auth.uid()) and is_active), false)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'admin' from public.profiles where id = (select auth.uid()) and is_active), false)
$$;

-- New auth user -> profile. Joins org by raw_app_meta_data.org_id (set server-side), else the first org.
-- If no org exists yet, creates a demo org and makes this user admin.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_role public.app_role := 'manager';
begin
  select id into v_org from public.organizations
   where id::text = coalesce(new.raw_app_meta_data ->> 'org_id', '') limit 1;
  if v_org is null then
    select id into v_org from public.organizations order by created_at limit 1;
  end if;
  if v_org is null then
    insert into public.organizations (name, slug) values ('Demo Education Center', 'demo') returning id into v_org;
    v_role := 'admin';
  end if;
  -- app_metadata can only be set server-side with the secret key (seed script, admin "create user").
  -- Never read the role from user_metadata: users can write it themselves at sign-up.
  if (new.raw_app_meta_data ->> 'role') in ('admin', 'head', 'manager') then
    v_role := (new.raw_app_meta_data ->> 'role')::public.app_role;
  end if;
  insert into public.profiles (id, org_id, full_name, email, role, locale)
  values (
    new.id, v_org,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email, v_role,
    coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'ru')
  );
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users for each row execute function public.handle_new_user();

-- Non-admins must not change their own role / org / active flag.
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.role is distinct from old.role or new.org_id is distinct from old.org_id
      or new.is_active is distinct from old.is_active)
     and not public.is_admin()
     and (select auth.uid()) is not null then
    raise exception 'only admin can change role, organization or active status' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger protect_profile_columns
before update on public.profiles for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------------
-- CRM entities
-- ---------------------------------------------------------------------------
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  owner_id uuid default auth.uid() references public.profiles (id) on delete set null,
  full_name text not null,
  phone text,
  email text,
  source text not null default 'other' check (source in ('telegram', 'instagram', 'website', 'walk_in', 'referral', 'phone', 'other')),
  status text not null default 'lead' check (status in ('lead', 'student', 'parent', 'former')),
  telegram_chat_id bigint,
  telegram_username text,
  language_code text,
  birth_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, telegram_chat_id)
);
create index on public.contacts (org_id, owner_id);
create index contacts_name_trgm on public.contacts using gin (full_name extensions.gin_trgm_ops);
create index contacts_phone_trgm on public.contacts using gin (phone extensions.gin_trgm_ops);
create index contacts_email_trgm on public.contacts using gin (email extensions.gin_trgm_ops);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  name text not null,
  color text not null default 'gray',
  unique (org_id, name)
);

create table public.contact_tags (
  contact_id uuid not null references public.contacts (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (contact_id, tag_id)
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  name text not null,
  description text,
  level text,
  price_kzt integer not null default 0 check (price_kzt >= 0),
  lessons_per_month integer not null default 8 check (lessons_per_month >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index courses_name_trgm on public.courses using gin (name extensions.gin_trgm_ops);

create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  code text, -- 'new','trial_booked','trial_done','paid','lost' -> translated in UI; null = custom stage, show name
  name text not null,
  position integer not null default 0,
  color text not null default 'slate',
  is_won boolean not null default false,
  is_lost boolean not null default false
);
create index on public.pipeline_stages (org_id, position);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  stage_id uuid not null references public.pipeline_stages (id) on delete restrict,
  owner_id uuid default auth.uid() references public.profiles (id) on delete set null,
  title text not null,
  amount_kzt integer not null default 0 check (amount_kzt >= 0),
  trial_at timestamptz,
  position double precision not null default 0,
  lost_reason text,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.deals (org_id, stage_id, position);
create index on public.deals (owner_id);
create index on public.deals (contact_id);
create index deals_title_trgm on public.deals using gin (title extensions.gin_trgm_ops);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  title text not null,
  description text,
  due_at timestamptz,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  done boolean not null default false,
  done_at timestamptz,
  assignee_id uuid default auth.uid() references public.profiles (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  deal_id uuid references public.deals (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.tasks (org_id, assignee_id, done);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete cascade,
  deal_id uuid references public.deals (id) on delete cascade,
  author_id uuid default auth.uid() references public.profiles (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  check (contact_id is not null or deal_id is not null)
);

-- ---------------------------------------------------------------------------
-- Communication
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  channel text not null default 'telegram' check (channel in ('telegram', 'web', 'simulated')),
  assignee_id uuid references public.profiles (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'closed')),
  last_message_at timestamptz not null default now(),
  last_message_preview text,
  unread_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (contact_id, channel)
);
create index on public.conversations (org_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  body text not null,
  sender_id uuid references public.profiles (id) on delete set null,
  tg_message_id bigint,
  status text not null default 'received' check (status in ('received', 'pending', 'sent', 'failed')),
  error text,
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, created_at);
create index messages_body_trgm on public.messages using gin (body extensions.gin_trgm_ops);

create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  title text not null,
  body text not null,
  language text not null default 'ru' check (language in ('en', 'ru', 'kk')),
  created_at timestamptz not null default now()
);

create table public.telegram_updates (
  update_id bigint primary key,
  received_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Education center
-- ---------------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  name text not null,
  teacher_name text,
  schedule text,
  capacity integer not null default 12 check (capacity > 0),
  start_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index groups_name_trgm on public.groups using gin (name extensions.gin_trgm_ops);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  lessons_left integer not null default 0,
  joined_at timestamptz not null default now(),
  primary key (group_id, contact_id)
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  lesson_date date not null,
  present boolean not null,
  created_at timestamptz not null default now(),
  unique (group_id, contact_id, lesson_date)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  deal_id uuid references public.deals (id) on delete set null,
  group_id uuid references public.groups (id) on delete set null,
  amount_kzt integer not null check (amount_kzt > 0),
  method text not null default 'kaspi' check (method in ('cash', 'card', 'kaspi', 'transfer')),
  lessons_added integer not null default 0 check (lessons_added >= 0),
  paid_at timestamptz not null default now(),
  note text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.payments (org_id, paid_at);

-- ---------------------------------------------------------------------------
-- AI cache & audit
-- ---------------------------------------------------------------------------
create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default public.auth_org_id() references public.organizations (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete cascade,
  kind text not null check (kind in ('reply', 'extract', 'lead', 'summary', 'nlq', 'weekly')),
  input_hash text not null,
  model text,
  output jsonb not null,
  status text not null default 'ok' check (status in ('ok', 'error', 'fallback')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.ai_insights (org_id, kind, input_hash);
create index on public.ai_insights (conversation_id, kind, created_at desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid references public.organizations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null, -- INSERT / UPDATE / DELETE
  entity text not null, -- table name
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (org_id, created_at desc);

create or replace function public.write_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_log (org_id, actor_id, action, entity, entity_id, details)
  values (
    (v_row ->> 'org_id')::uuid,
    (select auth.uid()),
    tg_op, tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'group_id'),
    case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)) else v_row end
  );
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['contacts','deals','tasks','courses','pipeline_stages','profiles','groups','group_members','payments','tags','message_templates','notes','organizations']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.write_audit()', t);
  end loop;
end $$;

-- updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger touch_contacts before update on public.contacts for each row execute function public.touch_updated_at();
create trigger touch_deals before update on public.deals for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.contacts enable row level security;
alter table public.tags enable row level security;
alter table public.contact_tags enable row level security;
alter table public.courses enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.deals enable row level security;
alter table public.tasks enable row level security;
alter table public.notes enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_templates enable row level security;
alter table public.telegram_updates enable row level security; -- no policies: service role only
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.attendance enable row level security;
alter table public.payments enable row level security;
alter table public.ai_insights enable row level security;
alter table public.audit_log enable row level security;

-- organizations
create policy org_select on public.organizations for select to authenticated using (id = (select public.auth_org_id()));
create policy org_update on public.organizations for update to authenticated using (id = (select public.auth_org_id()) and (select public.is_admin()));

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (org_id = (select public.auth_org_id()));
create policy profiles_update_self on public.profiles for update to authenticated using (id = (select auth.uid()));
create policy profiles_update_admin on public.profiles for update to authenticated using (org_id = (select public.auth_org_id()) and (select public.is_admin()));
create policy profiles_delete_admin on public.profiles for delete to authenticated using (org_id = (select public.auth_org_id()) and (select public.is_admin()) and id <> (select auth.uid()));

-- owned entities: managers see their own rows, head/admin see the whole org
create policy contacts_select on public.contacts for select to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())));
create policy contacts_insert on public.contacts for insert to authenticated
  with check (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())));
create policy contacts_update on public.contacts for update to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())))
  with check (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())));
create policy contacts_delete on public.contacts for delete to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));

create policy deals_select on public.deals for select to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())));
create policy deals_insert on public.deals for insert to authenticated
  with check (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())));
create policy deals_update on public.deals for update to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())))
  with check (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or owner_id = (select auth.uid())));
create policy deals_delete on public.deals for delete to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));

create policy tasks_select on public.tasks for select to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or assignee_id = (select auth.uid()) or created_by = (select auth.uid())));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (org_id = (select public.auth_org_id()));
create policy tasks_update on public.tasks for update to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or assignee_id = (select auth.uid()) or created_by = (select auth.uid())));
create policy tasks_delete on public.tasks for delete to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or created_by = (select auth.uid())));

create policy notes_select on public.notes for select to authenticated using (org_id = (select public.auth_org_id()));
create policy notes_insert on public.notes for insert to authenticated with check (org_id = (select public.auth_org_id()));
create policy notes_update on public.notes for update to authenticated using (org_id = (select public.auth_org_id()) and (author_id = (select auth.uid()) or (select public.is_head_or_admin())));
create policy notes_delete on public.notes for delete to authenticated using (org_id = (select public.auth_org_id()) and (author_id = (select auth.uid()) or (select public.is_head_or_admin())));

create policy conversations_select on public.conversations for select to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or assignee_id = (select auth.uid()) or assignee_id is null));
create policy conversations_update on public.conversations for update to authenticated
  using (org_id = (select public.auth_org_id()) and ((select public.is_head_or_admin()) or assignee_id = (select auth.uid()) or assignee_id is null));
create policy conversations_insert on public.conversations for insert to authenticated with check (org_id = (select public.auth_org_id()));

create policy messages_select on public.messages for select to authenticated
  using (org_id = (select public.auth_org_id()) and exists (select 1 from public.conversations c where c.id = conversation_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (org_id = (select public.auth_org_id()) and exists (select 1 from public.conversations c where c.id = conversation_id));
create policy messages_update on public.messages for update to authenticated
  using (org_id = (select public.auth_org_id()) and exists (select 1 from public.conversations c where c.id = conversation_id));

-- org-wide reference data: everyone reads, admin (or head where noted) writes
create policy courses_select on public.courses for select to authenticated using (org_id = (select public.auth_org_id()));
create policy courses_write on public.courses for all to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_admin()))
  with check (org_id = (select public.auth_org_id()) and (select public.is_admin()));

create policy stages_select on public.pipeline_stages for select to authenticated using (org_id = (select public.auth_org_id()));
create policy stages_write on public.pipeline_stages for all to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_admin()))
  with check (org_id = (select public.auth_org_id()) and (select public.is_admin()));

create policy tags_select on public.tags for select to authenticated using (org_id = (select public.auth_org_id()));
create policy tags_write on public.tags for all to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()))
  with check (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));

create policy contact_tags_all on public.contact_tags for all to authenticated
  using (exists (select 1 from public.contacts c where c.id = contact_id))
  with check (exists (select 1 from public.contacts c where c.id = contact_id));

create policy templates_select on public.message_templates for select to authenticated using (org_id = (select public.auth_org_id()));
create policy templates_write on public.message_templates for all to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()))
  with check (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));

create policy groups_select on public.groups for select to authenticated using (org_id = (select public.auth_org_id()));
create policy groups_write on public.groups for all to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()))
  with check (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));

create policy group_members_select on public.group_members for select to authenticated using (org_id = (select public.auth_org_id()));
create policy group_members_write on public.group_members for all to authenticated
  using (org_id = (select public.auth_org_id()))
  with check (org_id = (select public.auth_org_id()));

create policy attendance_select on public.attendance for select to authenticated using (org_id = (select public.auth_org_id()));
create policy attendance_write on public.attendance for all to authenticated
  using (org_id = (select public.auth_org_id()))
  with check (org_id = (select public.auth_org_id()));

create policy payments_select on public.payments for select to authenticated using (org_id = (select public.auth_org_id()));
create policy payments_insert on public.payments for insert to authenticated with check (org_id = (select public.auth_org_id()));
create policy payments_update on public.payments for update to authenticated using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));
create policy payments_delete on public.payments for delete to authenticated using (org_id = (select public.auth_org_id()) and (select public.is_admin()));

create policy ai_select on public.ai_insights for select to authenticated using (org_id = (select public.auth_org_id()));
create policy ai_insert on public.ai_insights for insert to authenticated with check (org_id = (select public.auth_org_id()));

create policy audit_select on public.audit_log for select to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Payments add lessons to the group balance
-- ---------------------------------------------------------------------------
create or replace function public.apply_payment_lessons()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.group_id is not null and new.lessons_added > 0 then
    update public.group_members set lessons_left = lessons_left + new.lessons_added
     where group_id = new.group_id and contact_id = new.contact_id;
  end if;
  return new;
end $$;
create trigger payments_apply_lessons after insert on public.payments for each row execute function public.apply_payment_lessons();

-- Attendance (present) consumes one lesson
create or replace function public.apply_attendance_lesson()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.present then
    update public.group_members set lessons_left = lessons_left - 1 where group_id = new.group_id and contact_id = new.contact_id;
  elsif tg_op = 'UPDATE' and new.present is distinct from old.present then
    update public.group_members set lessons_left = lessons_left + case when new.present then -1 else 1 end
     where group_id = new.group_id and contact_id = new.contact_id;
  end if;
  return new;
end $$;
create trigger attendance_apply_lesson after insert or update on public.attendance for each row execute function public.apply_attendance_lesson();

-- ---------------------------------------------------------------------------
-- Global search (RLS applies: security invoker)
-- ---------------------------------------------------------------------------
create or replace function public.search_all(q text, per_type integer default 5)
returns table (entity text, id uuid, title text, subtitle text, score real)
language sql stable security invoker set search_path = '' as $$
  with term as (select lower(trim(q)) as t)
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
          greatest(extensions.word_similarity((select t from term), lower(g.name)), 0)::real
     from public.groups g, term
    where length(term.t) > 0 and (lower(g.name) like '%' || term.t || '%' or lower(coalesce(g.teacher_name, '')) like '%' || term.t || '%'
       or extensions.word_similarity(term.t, lower(g.name)) > 0.4)
    order by 5 desc, g.name limit per_type)
$$;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.messages, public.conversations, public.deals;
