-- Audit rows must survive deletion of the things they describe (and must not block cascades:
-- deleting an organization fires audit triggers that reference the org being deleted).
alter table public.audit_log drop constraint if exists audit_log_org_id_fkey;
alter table public.audit_log drop constraint if exists audit_log_actor_id_fkey;
