-- Deals pipeline: "days in stage" support + index for open tasks.

alter table public.deals add column if not exists stage_changed_at timestamptz not null default now();

-- On insert the stage "starts" at created_at (so back-dated seed data shows realistic ages);
-- on update it restarts whenever stage_id changes.
create or replace function public.touch_deal_stage()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.stage_changed_at := new.created_at;
  elsif new.stage_id is distinct from old.stage_id then
    new.stage_changed_at := now();
  end if;
  return new;
end $$;

drop trigger if exists deals_stage_changed on public.deals;
create trigger deals_stage_changed before insert or update on public.deals
  for each row execute function public.touch_deal_stage();

create index if not exists tasks_open_due_idx on public.tasks (org_id, due_at) where not done;
create index if not exists tasks_deal_idx on public.tasks (deal_id);
create index if not exists notes_deal_idx on public.notes (deal_id);
