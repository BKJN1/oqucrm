-- Inbox slice: extra RLS policies needed by the inbox UI.

-- Managers may delete their own outgoing messages; head/admin may delete any message in the org.
create policy messages_delete on public.messages for delete to authenticated
  using (
    org_id = (select public.auth_org_id())
    and exists (select 1 from public.conversations c where c.id = conversation_id)
    and ((select public.is_head_or_admin()) or (direction = 'out' and sender_id = (select auth.uid())))
  );

-- Head/admin may delete whole conversations (cleanup of test chats).
create policy conversations_delete on public.conversations for delete to authenticated
  using (org_id = (select public.auth_org_id()) and (select public.is_head_or_admin()));

-- Contacts created by the Telegram webhook may have no owner (no active managers).
-- Any manager can see such a contact and "claim" it (set owner = self) when taking the conversation.
create policy contacts_select_unowned on public.contacts for select to authenticated
  using (org_id = (select public.auth_org_id()) and owner_id is null);
create policy contacts_claim_unowned on public.contacts for update to authenticated
  using (org_id = (select public.auth_org_id()) and owner_id is null)
  with check (org_id = (select public.auth_org_id()) and owner_id = (select auth.uid()));
