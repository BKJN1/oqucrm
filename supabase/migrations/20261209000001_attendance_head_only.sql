-- Attendance changes the lessons balance (trigger apply_attendance_lesson), so it is a head/admin action.
-- Before this, any user of the organization could mark any student of any group, including students of
-- other managers' contacts. Everyone in the organization can still read it (group rosters and history).
drop policy attendance_write on public.attendance;

create policy attendance_insert on public.attendance for insert to authenticated
  with check (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));
create policy attendance_update on public.attendance for update to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()))
  with check (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));
create policy attendance_delete on public.attendance for delete to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));
