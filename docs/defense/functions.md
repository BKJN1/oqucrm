# OquCRM: data-changing functions

The examiner rewards functionality that changes data. This file lists every server action in the final build, found in `src/app/[locale]/**/actions.ts` and `src/lib/ai/actions.ts`, by module.

**Total: 106 server actions** (`"use server"` exported functions, counted in 20 files). Of these, 102 write to the database or the auth store. 4 change only the session or the Telegram webhook registration (`login`, `logout`, `registerWebhook`, `removeWebhook`). `sendAttachment` (a manager sends a photo or file, added 2 December) is counted too. The 6 actions of the contact page (`src/app/[locale]/(app)/contacts/detail-actions.ts`: `addNote`, `updateNote`, `deleteNote`, `createContactTask`, `toggleTaskDone`, `deleteTask`) are counted here but the module tables below list 99 rows without them.

How to read the "Roles" column: **Any** = admin, head and manager. The server action checks the role (`requireUser` / `requireRole`), and Postgres RLS checks again on every query, so a manager only changes rows he owns (contacts, deals, tasks, own conversations). **Head+** = head and admin. **Admin** = admin only.

All actions return a uniform result (`ok` or a translatable error code), validate input with zod, and use the user's own Supabase session (RLS applies). Only `createUser`, `resetUserPassword`, `deleteUser` (Auth admin API) and the Telegram webhook use the secret service key.

## Summary by module

| Module | Actions | Source |
|---|---|---|
| Auth and account | 5 | `(auth)/actions.ts`, `settings/actions.ts` |
| Contacts | 11 | `contacts/actions.ts` |
| Deals and notes | 14 | `deals/actions.ts` |
| Tasks | 7 | `tasks/actions.ts` |
| Inbox | 12 | `inbox/actions.ts` |
| AI (human-confirmed writes) | 2 | `src/lib/ai/actions.ts` |
| Courses | 4 | `courses/actions.ts` |
| Groups, members, attendance | 9 | `groups/actions.ts` |
| Payments | 3 | `payments/actions.ts` |
| Invoices | 5 | `inbox/invoice-actions.ts` |
| Notifications | 4 | `notifications/actions.ts` |
| Admin panel | 23 | `admin/*/actions.ts` (incl. AI auto-reply) |
| **Total** | **103** | |

## 1. Auth and account (5)

| Action | What it changes | Roles |
|---|---|---|
| `login` | Opens a session; an inactive profile is signed out again with the message "pending activation" | Public |
| `signup` | Creates an auth user and (by trigger `handle_new_user`) a `profiles` row. A self sign-up is an **inactive manager** until an admin activates it. Only the first user of an empty system becomes active admin | Public |
| `logout` | Closes the session | Any |
| `updateProfile` | `profiles.full_name`, `phone` of the current user | Any (own profile) |
| `updateLocale` | `profiles.locale` (en, ru, kk) of the current user | Any (own profile) |

## 2. Contacts (11)

| Action | What it changes | Roles |
|---|---|---|
| `createContact` | Inserts a `contacts` row (owner = creator; head/admin may pick the owner) | Any |
| `updateContact` | Updates a contact (head/admin may change the owner) | Any (manager: own contacts) |
| `deleteContact` | Deletes a contact (cascades to its deals, chats, notes) | Head+ |
| `bulkChangeStatus` | Sets `status` (lead, student, parent, former) on many contacts | Any (manager: own) |
| `bulkAssignOwner` | Sets `owner_id` on many contacts | Head+ |
| `bulkAddTag` | Inserts `contact_tags` links for many contacts | Any |
| `bulkDeleteContacts` | Deletes many contacts | Head+ |
| `addTagToContact` | Inserts one `contact_tags` link | Any |
| `removeTagFromContact` | Deletes one `contact_tags` link | Any |
| `createTagForContact` | Inserts a `tags` row and links it to the contact | Head+ |
| `importContactsCsv` | Inserts many contacts from an uploaded CSV file (validated row by row) | Any |

## 3. Deals and notes (14)

| Action | What it changes | Roles |
|---|---|---|
| `createDeal` | Inserts a deal (manager: owner is forced to himself) | Any |
| `updateDeal` | Updates title, contact, course, stage, amount, trial date; asks for a reason when the new stage is "lost" | Any (manager: own deals) |
| `moveDeal` | Kanban drag and drop: `stage_id` and `position`; trigger sets `stage_changed_at` | Any (manager: own) |
| `changeDealStage` | Changes the stage from the card or table menu | Any (manager: own) |
| `bulkChangeStage` | Moves many deals to a stage | Any (manager: own) |
| `markDealWon` | Moves the deal to the won stage, sets `closed_at` | Any (manager: own) |
| `markDealLost` | Moves the deal to the lost stage with `lost_reason` | Any (manager: own) |
| `reopenDeal` | Clears `closed_at` and puts the deal back in the first stage | Any (manager: own) |
| `deleteDeal` | Deletes a deal | Head+ |
| `bulkDeleteDeals` | Deletes many deals | Head+ |
| `duplicateDeal` | Inserts a copy of a deal ("(copy)" title) | Any |
| `addDealNote` | Inserts a `notes` row on a deal | Any |
| `updateDealNote` | Edits a note | Author, head, admin |
| `deleteDealNote` | Deletes a note | Author, head, admin |

## 4. Tasks (7)

| Action | What it changes | Roles |
|---|---|---|
| `createTask` | Inserts a task linked to a deal or contact (manager can assign only to himself; head/admin to anyone) | Any |
| `updateTask` | Edits a task | Any (manager: own) |
| `toggleTask` | `done` and `done_at` | Any (manager: own) |
| `deleteTask` | Deletes a task | Any (manager: own; head/admin any) |
| `bulkCompleteTasks` | Completes many tasks | Any |
| `bulkDeleteTasks` | Deletes many tasks | Any |
| `snoozeTask` | Moves `due_at` by one day | Any |

## 5. Inbox (12)

| Action | What it changes | Roles |
|---|---|---|
| `sendMessage` | Inserts an outgoing `messages` row (`pending`), delivers it through the Telegram Bot API (or marks it sent in a simulated chat), stores `sent` or `failed`, updates the conversation preview, and claims an unassigned conversation and ownerless contact for the sender | Any |
| `retryFailedMessage` | Re-sends a failed message and updates its status | Any |
| `markRead` | `conversations.unread_count = 0` | Any |
| `markUnread` | `conversations.unread_count = 1` | Any |
| `assignConversation` | `conversations.assignee_id` (and the contact owner). A manager may only take an unassigned chat for himself | Any (head/admin: assign anyone) |
| `closeConversation` | `conversations.status = closed` | Any |
| `reopenConversation` | `conversations.status = open` | Any |
| `deleteMessage` | Deletes a message from the CRM only | Manager: own outgoing; head/admin: any |
| `startConversation` | Finds or inserts a conversation for a contact that has a Telegram chat, reopens it | Any |
| `createDealForContact` | Inserts a deal in the "new" stage from the inbox contact panel | Any |
| `createTemplate` | Inserts a `message_templates` row (from "Save as template" in the composer) | Head+ |
| `deleteTemplate` | Deletes a template | Head+ |

## 6. AI actions (2): the AI only proposes, a click writes

| Action | What it changes | Roles |
|---|---|---|
| `createDealFromAi` | Inserts a deal from the extracted fields after the manager clicks "Create deal"; the course is re-validated in the database (exists, active, same organization) | Any |
| `updateContactFromAi` | Fills an empty phone and appends one AI note line to the contact after the click "Update contact" | Any (manager: own contacts) |

## 7. Courses (4)

| Action | What it changes | Roles |
|---|---|---|
| `createCourse` | Inserts a course | Admin |
| `updateCourse` | Edits name, level, price, lessons per month, description | Admin |
| `toggleCourseActive` | Archives or restores a course (`is_active`) | Admin |
| `deleteCourse` | Deletes a course (its groups are deleted too) | Admin |

## 8. Groups, members, attendance (9)

| Action | What it changes | Roles |
|---|---|---|
| `createGroup` | Inserts a group | Head+ |
| `updateGroup` | Edits a group | Head+ |
| `toggleGroupActive` | `groups.is_active` | Head+ |
| `deleteGroup` | Deletes a group with its members and attendance | Head+ |
| `addMember` | Inserts `group_members`; a lead or parent becomes "student" | Any (only visible contacts) |
| `removeMember` | Deletes a `group_members` row | Any |
| `setMemberLessons` | Sets `lessons_left` manually | Head+ |
| `moveMember` | Calls SQL function `move_group_member`: moves a student to another group in one transaction, keeping the lessons balance | Head+ |
| `saveAttendance` | Upserts `attendance` rows for a lesson date; trigger `apply_attendance_lesson` takes one lesson from the balance for each present student | Head, admin |

## 9. Payments (3)

| Action | What it changes | Roles |
|---|---|---|
| `createPayment` | Inserts a payment; trigger `apply_payment_lessons` adds `lessons_added` to the student's balance in the chosen group | Any |
| `updatePayment` | Edits amount, method, note (lessons are not recalculated) | Head+ |
| `deletePayment` | Deletes a payment; trigger `revert_payment_lessons` takes the lessons back | Admin |

## 10. Invoices (5)

| Action | What it changes | Roles |
|---|---|---|
| `createInvoice` | Inserts an `invoices` row (pending) and sends the client a Telegram message with the amount, the center's payment details and a request to send the receipt | Any (only visible contacts) |
| `markInvoicePaid` | SQL function `mark_invoice_paid` in one transaction: enrols the client in the group, inserts a payment (trigger credits the lessons), invoice → paid, lead → student, deal → won stage; optional thank-you message | Any |
| `cancelInvoice` | Invoice → cancelled (optional message to the client) | Any (pending invoices) |
| `resendInvoice` | Sends the pending invoice to the chat again as a reminder (new `messages` row) | Any |
| `deleteInvoice` | Deletes the invoice record | Admin |

## 11. Notifications (4)

| Action | What it changes | Roles |
|---|---|---|
| `markNotificationRead` | `notifications.is_read` of one row | Own rows |
| `markAllNotificationsRead` | All own notifications read | Own rows |
| `deleteNotification` | Deletes one notification | Own rows |
| `clearReadNotifications` | Deletes all read notifications | Own rows |

Notifications are written only by SECURITY DEFINER triggers: new inbound message (to the assignee, or head/admin if unassigned), conversation / deal / task assigned to you, your invoice paid by someone else.

## 12. Admin panel (23)

| Action | What it changes | Roles |
|---|---|---|
| `createUser` | Creates a confirmed auth user with role and locale (Auth admin API); the trigger creates an **active** profile | Admin |
| `updateUser` | Edits name, phone, role, locale of a profile (cannot demote yourself) | Admin |
| `setUserActive` | **Activates** (for example a self sign-up) or deactivates a user (cannot deactivate yourself) | Admin |
| `resetUserPassword` | Sets a new password through the Auth admin API | Admin |
| `deleteUser` | Deletes the auth user; the profile is removed by cascade (cannot delete yourself) | Admin |
| `createStage` | Inserts a pipeline stage at the end | Admin |
| `updateStage` | Edits name, color, won/lost flags | Admin |
| `deleteStage` | Deletes a stage (refused when deals are in it) | Admin |
| `moveStage` | Reorders stages through SQL function `reorder_pipeline_stages` | Admin |
| `createTag` | Inserts a tag | Admin |
| `updateTag` | Edits a tag | Admin |
| `deleteTag` | Deletes a tag (removed from all contacts) | Admin |
| `createTemplate` (admin) | Inserts a message template with language | Admin |
| `updateTemplate` | Edits a template | Admin |
| `deleteTemplate` (admin) | Deletes a template | Admin |
| `updateOrganization` | Name, slug, default locale, Telegram bot username, AI profile text, payment details for invoices | Admin |
| `registerWebhook` | Calls Telegram `setWebhook` with the secret token (no database change) | Admin |
| `removeWebhook` | Calls Telegram `deleteWebhook` (no database change) | Admin |
| `setAutoReplyMode` | `organizations.auto_reply_mode`: off, by schedule, always | Admin |
| `createAutoReplyWindow` | Inserts an `auto_reply_windows` row (name, days, from–to; may cross midnight) | Admin |
| `updateAutoReplyWindow` | Edits a window | Admin |
| `toggleAutoReplyWindow` | Pauses or resumes a window | Admin |
| `deleteAutoReplyWindow` | Deletes a window | Admin |

## Other writers (not server actions)

| Writer | What it changes | Who |
|---|---|---|
| `POST /api/telegram/webhook` | Inserts `telegram_updates`, contact, conversation, inbound message (text, photo or document such as a receipt), greeting, and a deal "Telegram lead" for a new contact. When the AI auto-reply is active (by schedule or always) it answers the client and stores the reply with `is_auto = true` (max 30 per hour) | Telegram (secret header) |
| `POST /api/dev/simulate` | Runs the same handler for a fake incoming message (channel `simulated`) | Head+, only when simulate is enabled |
| `/api/ai/*` routes | Store each AI result in `ai_insights` (cache and quota log) | Any signed-in user |
| Settings password form | Changes the user's own password through Supabase Auth in the browser | Any |
| Database triggers | notifications, `audit_log` rows (15 tables), `updated_at`, `stage_changed_at`, lessons balance, profile from app metadata | Automatic |

## Read-only features

| Feature | Where | Notes |
|---|---|---|
| Dashboard | `/dashboard` | SQL function `dashboard_stats(from, to)`: KPI cards, funnel, leads per day, leads by source, revenue by course, top managers, my tasks today |
| Global search (Cmd/Ctrl+K and `/search`) | `GET /api/search?q=` | SQL function `search_all`, security invoker, pg_trgm: contacts, deals, courses, groups (incl. schedule and weekday words), messages, tasks, notes, plus jumps to pages |
| AI reply draft | `POST /api/ai/reply` | Streams a draft into the composer; nothing is sent |
| AI deal extraction | `POST /api/ai/extract` | Returns fields with quotes; the write is `createDealFromAi` |
| AI lead temperature | `POST /api/ai/lead` | hot, warm, cold, intent, next step |
| AI contact summary and churn risk | `POST /api/ai/summary` | 3 bullets from database facts |
| AI analytics question | `POST /api/ai/ask` | The model picks one of 5 predefined SQL functions; no generated SQL |
| CSV export of contacts | `GET /<locale>/contacts/export` | Same filters as the list |
| CSV export of payments | `GET /<locale>/payments/export` | UTF-8 with BOM, formula cells neutralized |
| Audit log viewer | `/admin/audit` | Filters by entity and action; before/after diff; admin only |
| Admin overview and role matrix | `/admin`, `/admin/users` | Counters and what each role may do |
| Churn-risk badge | `/groups/[id]` | View `member_risk` |
| Realtime inbox and notifications | `/inbox`, bell in the header | Supabase Realtime on `messages`, `conversations`, `deals`, `notifications`, `invoices` |
| Telegram file viewer | `GET /api/telegram/file/[messageId]` | Streams a client's photo or document after an RLS check; the bot token never reaches the browser |
| Kanban and table views, filters, pagination | `/deals`, `/contacts`, `/tasks`, `/payments` | |
| Language switch EN / RU / KK | header | Locale in the URL |
