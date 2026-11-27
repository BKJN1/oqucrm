-- Admin panel: atomic stage reordering + audit-log filter index.

-- Re-numbers pipeline stages by the order of the given id array (1..n).
-- SECURITY INVOKER: RLS still applies, so only admins can change positions.
create or replace function public.reorder_pipeline_stages(p_ids uuid[])
returns void language sql security invoker set search_path = '' as $$
  update public.pipeline_stages s
     set position = x.ord::integer
    from unnest(p_ids) with ordinality as x(id, ord)
   where s.id = x.id
$$;

-- Audit log page filters by entity / action and sorts by time.
create index if not exists audit_log_entity_idx on public.audit_log (org_id, entity, created_at desc);
create index if not exists audit_log_action_idx on public.audit_log (org_id, action, created_at desc);
