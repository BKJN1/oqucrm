-- RLS / role-matrix test. Runs inside one transaction and ROLLS BACK: no data is changed.
--   Get-Content scripts/rls-test.sql | docker exec -i supabase_db_crm-final psql -U postgres -v ON_ERROR_STOP=1
-- Impersonates each seeded user the way PostgREST does: `set local role authenticated` + request.jwt.claims.
-- Any violated expectation raises an exception (non-zero exit with ON_ERROR_STOP).

begin;

-- Switch identity. null = anonymous. Always goes back to the superuser first, so it can be called repeatedly.
create function pg_temp.act(p_uid uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  if p_uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
  end if;
end $$;

create function pg_temp.expect(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'RLS TEST FAILED: %', p_msg; end if;
  raise notice 'ok   - %', p_msg;
end $$;

do $$
declare
  v_admin uuid; v_head uuid; v_aliya uuid; v_dias uuid;
  v_org uuid; v_org2 uuid;
  v_total_deals int; v_aliya_deals int; v_total_contacts int;
  v_dias_deal uuid; v_dias_contact uuid; v_aliya_contact uuid; v_aliya_deal uuid;
  v_stage uuid; v_member_group uuid; v_member_contact uuid;
  v_total_pay int; v_aliya_pay int;
  n int;
begin
  -- ---- fixtures (as superuser) ----
  select id into v_admin from public.profiles where email = 'admin@oqu.kz';
  select id into v_head  from public.profiles where email = 'head@oqu.kz';
  select id into v_aliya from public.profiles where email = 'aliya@oqu.kz';
  select id into v_dias  from public.profiles where email = 'dias@oqu.kz';
  if v_admin is null or v_head is null or v_aliya is null or v_dias is null then
    raise exception 'seeded users not found (run the seed first)';
  end if;
  select org_id into v_org from public.profiles where id = v_admin;
  insert into public.organizations (name, slug) values ('Other tenant', 'rls-test-other') returning id into v_org2;

  select count(*) into v_total_deals    from public.deals where org_id = v_org;
  select count(*) into v_aliya_deals    from public.deals where owner_id = v_aliya;
  select count(*) into v_total_contacts from public.contacts where org_id = v_org;
  select id into v_dias_deal     from public.deals    where owner_id = v_dias  limit 1;
  select id into v_aliya_deal    from public.deals    where owner_id = v_aliya limit 1;
  select id into v_dias_contact  from public.contacts where owner_id = v_dias  limit 1;
  select id into v_aliya_contact from public.contacts where owner_id = v_aliya limit 1;
  select count(*) into v_total_pay from public.payments where org_id = v_org;
  select count(*) into v_aliya_pay from public.payments p join public.contacts c on c.id = p.contact_id where c.owner_id = v_aliya;
  select id into v_stage from public.pipeline_stages where org_id = v_org limit 1;
  select group_id, contact_id into v_member_group, v_member_contact from public.group_members limit 1;
  perform pg_temp.expect(v_aliya_deals > 0 and v_dias_deal is not null and v_dias_contact is not null, 'fixtures present');

  -- =========================================================== manager (aliya)
  perform pg_temp.act(v_aliya);

  select count(*) into n from public.deals;
  perform pg_temp.expect(n = v_aliya_deals and n < v_total_deals, 'manager sees only own deals');

  select count(*) into n from public.contacts where owner_id is not null and owner_id <> v_aliya;
  perform pg_temp.expect(n = 0, 'manager sees no contact owned by another manager');

  select count(*) into n from public.notes n2 where n2.contact_id = v_dias_contact;
  perform pg_temp.expect(n = 0, 'manager cannot read notes of another manager''s contact');

  update public.deals set title = 'hacked' where id = v_dias_deal;
  get diagnostics n = row_count;
  perform pg_temp.expect(n = 0, 'manager cannot update another manager''s deal');

  delete from public.deals where id = v_aliya_deal;
  get diagnostics n = row_count;
  perform pg_temp.expect(n = 0, 'manager cannot delete deals (head/admin only)');

  begin
    update public.profiles set role = 'admin' where id = v_aliya;
    raise exception 'RLS TEST FAILED: manager escalated own role';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot set own role to admin');
  end;

  begin
    update public.profiles set org_id = v_org2 where id = v_aliya;
    raise exception 'RLS TEST FAILED: manager changed own organization';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot change own org_id');
  end;

  begin
    update public.profiles set is_active = false where id = v_aliya;
    raise exception 'RLS TEST FAILED: manager changed is_active';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot change own is_active');
  end;

  update public.profiles set role = 'admin' where id = v_dias;
  get diagnostics n = row_count;
  perform pg_temp.expect(n = 0, 'manager cannot edit another user''s profile');

  update public.profiles set full_name = full_name where id = v_aliya;
  get diagnostics n = row_count;
  perform pg_temp.expect(n = 1, 'manager can edit own profile');

  select count(*) into n from public.audit_log;
  perform pg_temp.expect(n = 0, 'manager cannot read audit_log');

  begin
    insert into public.deals (contact_id, stage_id, title, owner_id) values (v_aliya_contact, v_stage, 'x', v_dias);
    raise exception 'RLS TEST FAILED: manager created a deal owned by someone else';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot create a deal for another owner (mass assignment)');
  end;

  begin
    insert into public.deals (contact_id, stage_id, title) values (v_dias_contact, v_stage, 'x');
    raise exception 'RLS TEST FAILED: manager attached a deal to an invisible contact';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot attach a deal to a contact they cannot see');
  end;

  begin
    update public.contacts set owner_id = v_dias where id = v_aliya_contact;
    raise exception 'RLS TEST FAILED: manager reassigned own contact';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot hand a contact to another owner');
  end;

  begin
    insert into public.tasks (title, assignee_id) values ('x', v_dias);
    raise exception 'RLS TEST FAILED: manager assigned a task to someone else';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot assign tasks to others');
  end;

  begin
    insert into public.courses (name) values ('x');
    raise exception 'RLS TEST FAILED: manager created a course';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot insert courses');
  end;

  begin
    insert into public.pipeline_stages (name) values ('x');
    raise exception 'RLS TEST FAILED: manager created a stage';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot insert pipeline stages');
  end;

  begin
    insert into public.notes (contact_id, body) values (v_dias_contact, 'x');
    raise exception 'RLS TEST FAILED: manager wrote a note on an invisible contact';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot add notes to invisible contacts');
  end;

  begin
    insert into public.payments (contact_id, amount_kzt) values (v_dias_contact, 1000);
    raise exception 'RLS TEST FAILED: manager recorded a payment for an invisible contact';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'manager cannot record payments for invisible contacts');
  end;

  select count(*) into n from public.payments;
  perform pg_temp.expect(n = v_aliya_pay and n < v_total_pay, 'manager sees only payments of own contacts');
  perform pg_temp.expect((public.dashboard_stats(current_date - 3650, current_date)->>'revenue')::int
    = (select coalesce(sum(amount_kzt), 0) from public.payments), 'manager dashboard revenue counts only own payments');

  if v_member_group is not null then
    update public.group_members set lessons_left = 999 where group_id = v_member_group and contact_id = v_member_contact;
    get diagnostics n = row_count;
    perform pg_temp.expect(n = 0, 'manager cannot edit the lessons balance directly');

    begin
      insert into public.attendance (group_id, contact_id, lesson_date, present)
      values (v_member_group, v_member_contact, date '2000-01-03', true);
      raise exception 'RLS TEST FAILED: manager marked attendance';
    exception when insufficient_privilege then
      perform pg_temp.expect(true, 'manager cannot mark attendance (head/admin only)');
    end;
  end if;

  select count(*) into n from public.ai_insights where kind <> 'nlq' and created_by is distinct from v_aliya
     and conversation_id is null and contact_id = v_dias_contact;
  perform pg_temp.expect(n = 0, 'manager cannot read AI insights of an invisible contact');

  perform pg_temp.expect(public.ai_calls_last_hour() >= 0, 'AI quota counter works for managers');

  -- =========================================================== second manager (dias)
  perform pg_temp.act(v_dias);
  select count(*) into n from public.deals where id = v_aliya_deal;
  perform pg_temp.expect(n = 0, 'second manager cannot see the first manager''s deal');
  select count(*) into n from public.payments where contact_id = v_aliya_contact;
  perform pg_temp.expect(n = 0, 'second manager cannot see payments of the first manager''s contacts');

  -- =========================================================== head
  perform pg_temp.act(v_head);
  select count(*) into n from public.deals;
  perform pg_temp.expect(n = v_total_deals, 'head sees all deals in the organization');
  select count(*) into n from public.contacts;
  perform pg_temp.expect(n = v_total_contacts, 'head sees all contacts in the organization');
  select count(*) into n from public.payments;
  perform pg_temp.expect(n = v_total_pay, 'head sees all payments in the organization');
  select count(*) into n from public.audit_log;
  perform pg_temp.expect(n = 0, 'head cannot read audit_log');

  begin
    insert into public.courses (name) values ('x');
    raise exception 'RLS TEST FAILED: head created a course';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'head cannot insert courses');
  end;

  begin
    insert into public.pipeline_stages (name) values ('x');
    raise exception 'RLS TEST FAILED: head created a stage';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'head cannot insert pipeline stages');
  end;

  update public.profiles set role = 'admin' where id = v_aliya;
  get diagnostics n = row_count;
  perform pg_temp.expect(n = 0, 'head cannot change another user''s role');

  begin
    update public.profiles set role = 'admin' where id = v_head;
    raise exception 'RLS TEST FAILED: head escalated own role';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'head cannot set own role to admin');
  end;

  insert into public.tags (name) values ('rls-test-tag');
  perform pg_temp.expect(true, 'head can create tags');

  update public.deals set title = title where id = v_dias_deal;
  get diagnostics n = row_count;
  perform pg_temp.expect(n = 1, 'head can update any deal in the organization');

  if v_member_group is not null then
    insert into public.attendance (group_id, contact_id, lesson_date, present)
    values (v_member_group, v_member_contact, date '2000-01-03', true);
    select count(*) into n from public.attendance where group_id = v_member_group and lesson_date = date '2000-01-03';
    perform pg_temp.expect(n = 1, 'head can mark attendance');
  end if;

  -- =========================================================== admin
  perform pg_temp.act(v_admin);
  select count(*) into n from public.deals;
  perform pg_temp.expect(n = v_total_deals, 'admin sees all deals');
  select count(*) into n from public.audit_log;
  perform pg_temp.expect(n > 0, 'admin can read audit_log');
  insert into public.courses (name) values ('rls-test-course');
  perform pg_temp.expect(true, 'admin can insert courses');
  insert into public.pipeline_stages (name) values ('rls-test-stage');
  perform pg_temp.expect(true, 'admin can insert pipeline stages');
  update public.profiles set role = 'head' where id = v_dias;
  get diagnostics n = row_count;
  perform pg_temp.expect(n = 1, 'admin can change a user''s role in own org');

  begin
    update public.profiles set org_id = v_org2 where id = v_admin;
    raise exception 'RLS TEST FAILED: admin moved themselves to another tenant';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'admin cannot move a profile to another organization');
  end;

  select count(*) into n from public.organizations where id = v_org2;
  perform pg_temp.expect(n = 0, 'admin cannot see another organization');

  -- =========================================================== anonymous
  perform pg_temp.act(null);
  begin
    select count(*) into n from public.contacts; -- no privilege OR no policy: nothing may come back
  exception when insufficient_privilege then
    n := 0;
  end;
  perform pg_temp.expect(n = 0, 'anonymous role reads no contacts');
  begin
    perform public.auth_org_id();
    raise exception 'RLS TEST FAILED: anon can call auth_org_id()';
  exception when insufficient_privilege then
    perform pg_temp.expect(true, 'anon cannot execute helper functions');
  end;

  -- =========================================================== auto-reply, invoices, notifications
  declare
    v_inv uuid; v_pay uuid; v_win uuid;
  begin
    perform pg_temp.act(v_aliya);
    begin
      insert into public.auto_reply_windows (label, start_time, end_time) values ('x', '13:00', '14:00');
      raise exception 'RLS TEST FAILED: manager created an auto-reply window';
    exception when insufficient_privilege then
      perform pg_temp.expect(true, 'manager cannot create auto-reply windows');
    end;
    update public.organizations set auto_reply_mode = 'always';
    get diagnostics n = row_count;
    perform pg_temp.expect(n = 0, 'manager cannot switch auto-reply mode');
    begin
      perform * from public.group_availability_for(v_org);
      raise exception 'RLS TEST FAILED: user can call group_availability_for()';
    exception when insufficient_privilege then
      perform pg_temp.expect(true, 'group_availability_for() is server-only');
    end;

    perform pg_temp.act(v_admin);
    insert into public.auto_reply_windows (label, start_time, end_time) values ('Lunch', '13:00', '14:00') returning id into v_win;
    perform pg_temp.expect(v_win is not null, 'admin creates an auto-reply window');

    -- Invoices follow contact visibility.
    perform pg_temp.act(v_aliya);
    begin
      insert into public.invoices (contact_id, description, amount_kzt, created_by) values (v_dias_contact, 'x', 1000, v_aliya);
      raise exception 'RLS TEST FAILED: manager billed another manager''s contact';
    exception when insufficient_privilege then
      perform pg_temp.expect(true, 'manager cannot bill a contact she cannot see');
    end;
    perform pg_temp.act(v_dias);
    insert into public.invoices (contact_id, description, amount_kzt, created_by) values (v_dias_contact, 'Test', 1000, v_dias) returning id into v_inv;
    perform pg_temp.act(v_aliya);
    select count(*) into n from public.invoices where id = v_inv;
    perform pg_temp.expect(n = 0, 'manager does not see invoices of other managers'' contacts');
    perform pg_temp.act(v_dias);
    v_pay := public.mark_invoice_paid(v_inv, 'kaspi');
    select count(*) into n from public.payments where id = v_pay and amount_kzt = 1000;
    perform pg_temp.expect(n = 1, 'paying an invoice records the payment');
    begin
      perform public.mark_invoice_paid(v_inv, 'kaspi');
      raise exception 'RLS TEST FAILED: invoice paid twice';
    exception when object_not_in_prerequisite_state then
      perform pg_temp.expect(true, 'an invoice cannot be paid twice');
    end;

    -- Invoice integrity (guard trigger): final state, fixed details, same-tenant links.
    begin
      update public.invoices set status = 'cancelled', cancelled_at = now() where id = v_inv;
      raise exception 'RLS TEST FAILED: a paid invoice was cancelled';
    exception when object_not_in_prerequisite_state then
      perform pg_temp.expect(true, 'a paid invoice cannot be cancelled');
    end;
    begin
      update public.invoices set amount_kzt = 1 where id = v_inv;
      raise exception 'RLS TEST FAILED: invoice amount changed';
    exception when check_violation then
      perform pg_temp.expect(true, 'invoice amount cannot be changed');
    end;
    declare
      v_inv2 uuid; v_other_deal uuid;
    begin
      insert into public.invoices (contact_id, description, amount_kzt, created_by) values (v_dias_contact, 'Second', 500, v_dias) returning id into v_inv2;
      begin
        update public.invoices set status = 'paid', method = 'kaspi', paid_at = now() where id = v_inv2;
        raise exception 'RLS TEST FAILED: invoice marked paid without a payment';
      exception when check_violation then
        perform pg_temp.expect(true, 'an invoice cannot be marked paid without a payment');
      end;
      begin
        update public.invoices set status = 'paid', method = 'kaspi', paid_at = now(), payment_id = v_pay where id = v_inv2;
        raise exception 'RLS TEST FAILED: invoice linked to a foreign payment';
      exception when check_violation then
        perform pg_temp.expect(true, 'a paid invoice needs a payment with the same client and amount');
      end;
      update public.invoices set status = 'cancelled', cancelled_at = now() where id = v_inv2;
      perform pg_temp.expect(true, 'a pending invoice can be cancelled');
      begin
        update public.invoices set status = 'pending', cancelled_at = null where id = v_inv2;
        raise exception 'RLS TEST FAILED: cancelled invoice reopened';
      exception when object_not_in_prerequisite_state then
        perform pg_temp.expect(true, 'a cancelled invoice cannot be reopened');
      end;
      select d.id into v_other_deal from public.deals d where d.contact_id <> v_dias_contact and d.owner_id = v_dias limit 1;
      perform pg_temp.expect(v_other_deal is not null, 'fixture: another deal of the same manager exists');
      begin
        insert into public.invoices (contact_id, deal_id, description, amount_kzt, created_by) values (v_dias_contact, v_other_deal, 'Bad', 500, v_dias);
        raise exception 'RLS TEST FAILED: invoice created with another client deal';
      exception when check_violation then
        perform pg_temp.expect(true, 'an invoice cannot reference a deal of another client');
      end;
    end;

    -- Notifications: written by triggers only, each user sees only their own.
    begin
      insert into public.notifications (user_id, kind, title) values (v_dias, 'message', 'x');
      raise exception 'RLS TEST FAILED: user inserted a notification';
    exception when insufficient_privilege then
      perform pg_temp.expect(true, 'users cannot write notifications directly');
    end;
    select count(*) into n from public.notifications where user_id <> v_dias;
    perform pg_temp.expect(n = 0, 'a user sees only their own notifications');
  end;

  perform pg_temp.act(v_admin);
  perform pg_temp.expect(true, 'done');
  execute 'reset role';
  raise notice 'ALL RLS TESTS PASSED';
end $$;

rollback;
