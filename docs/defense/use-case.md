# OquCRM: use-case overview

The formal diagram is `docs/defense/use-case.puml` (PlantUML). This file gives a Mermaid approximation and the actor to use-case table. The slide of the same name draws all 40 use cases (`docs/defense/use-case-slide.svg`). The slide of the same name draws all 40 use cases (`docs/defense/use-case-slide.svg`). Use cases were checked against the real screens in `src/app/[locale]/(app)/**` and the server actions listed in `docs/defense/functions.md`.

Notation: `<<extend>>` means the optional use case adds behaviour to the base use case (Get AI reply suggestion extends Reply to client; Extract deal fields extends Create deal from chat). `<<include>>` means the base use case always needs the included one (Register payment manually includes Search records, because the payment form picks the contact with a search box). Generalization: Head of Sales inherits all Manager use cases, Admin inherits all Head use cases.

Self-registration: a user who signs up on `/signup` gets an **inactive** manager account (migration `20261127008000_security.sql`). Login is refused with "Account created. An administrator must activate it before you can sign in." until the Admin switches the user to active in **Admin > Users** (action `setUserActive`). Users created by the Admin in the same screen are active at once.

Roles: attendance, groups, deleting contacts and deals, templates and tags belong to Head and Admin; users, courses, stages, the audit log and the AI auto-reply schedule to the Admin only. Counted on 9 December 2026: **7 actors** (client, new staff user, manager, head of sales, admin, AI service, Telegram) and **40 use cases**.

Roles: attendance, groups, deleting contacts and deals, templates and tags belong to Head and Admin; users, courses, stages, the audit log and the AI auto-reply schedule to the Admin only. Counted on 9 December 2026: **7 actors** (client, new staff user, manager, head of sales, admin, AI service, Telegram) and **40 use cases**.

```mermaid
flowchart LR
    Client(["Client (Telegram)"])
    NewUser(["New staff user"])
    Manager(["Manager"])
    Head(["Head of sales"])
    Admin(["Admin"])
    AI(["AI service"])
    TG(["Telegram"])

    Head -. inherits .-> Manager
    Admin -. inherits .-> Head

    subgraph OquCRM
        UC_write_bot(["Write to the bot"])
        UC_signup(["Sign up (stays inactive)"])
        UC_login(["Log in"])
        UC_reply(["Reply to client"])
        UC_ai_reply(["Get AI reply draft"])
        UC_send_file(["Send photo or file"])
        UC_take_chat(["Take an unassigned chat"])
        UC_create_deal(["Create deal from chat"])
        UC_extract(["Extract deal fields"])
        UC_contacts(["Manage contacts, tags, CSV"])
        UC_move_deal(["Move deal in pipeline"])
        UC_deals(["Manage deals and notes"])
        UC_tasks(["Manage tasks"])
        UC_search(["Search records"])
        UC_invoice(["Issue invoice"])
        UC_confirm_pay(["Confirm payment"])
        UC_cancel_inv(["Cancel or resend invoice"])
        UC_payment(["Register payment manually"])
        UC_dashboard(["View dashboard"])
        UC_ask(["Ask analytics question"])
        UC_summary(["Contact summary, churn risk"])
        UC_settings(["Profile, language, password"])
        UC_notif(["See notifications"])
        UC_assign(["Assign conversations"])
        UC_attendance(["Mark attendance"])
        UC_groups(["Manage groups, lessons"])
        UC_edit_pay(["Edit payments"])
        UC_del_data(["Delete contacts and deals"])
        UC_templates(["Manage message templates"])
        UC_tags(["Manage tags"])
        UC_simulate(["Simulate incoming message"])
        UC_users(["Manage users and roles"])
        UC_activate(["Activate new users"])
        UC_courses(["Manage courses"])
        UC_stages(["Configure pipeline stages"])
        UC_org(["Organization and AI profile"])
        UC_webhook(["Connect Telegram bot"])
        UC_audit(["View audit log"])
        UC_del_pay(["Delete payments"])
        UC_autoreply(["Set AI auto-reply schedule"])
    end

    Client --> UC_write_bot
    NewUser --> UC_signup
    Manager --> UC_login
    Manager --> UC_reply
    Manager --> UC_ai_reply
    Manager --> UC_send_file
    Manager --> UC_take_chat
    Manager --> UC_create_deal
    Manager --> UC_extract
    Manager --> UC_contacts
    Manager --> UC_move_deal
    Manager --> UC_deals
    Manager --> UC_tasks
    Manager --> UC_search
    Manager --> UC_invoice
    Manager --> UC_confirm_pay
    Manager --> UC_cancel_inv
    Manager --> UC_payment
    Manager --> UC_dashboard
    Manager --> UC_ask
    Manager --> UC_summary
    Manager --> UC_settings
    Manager --> UC_notif
    Head --> UC_assign
    Head --> UC_attendance
    Head --> UC_groups
    Head --> UC_edit_pay
    Head --> UC_del_data
    Head --> UC_templates
    Head --> UC_tags
    Head --> UC_simulate
    Admin --> UC_users
    Admin --> UC_activate
    Admin --> UC_courses
    Admin --> UC_stages
    Admin --> UC_org
    Admin --> UC_webhook
    Admin --> UC_audit
    Admin --> UC_del_pay
    Admin --> UC_autoreply

    UC_ai_reply --> AI
    UC_extract --> AI
    UC_ask --> AI
    UC_summary --> AI
    UC_autoreply --> AI
    UC_write_bot --> TG
    UC_reply --> TG
    UC_send_file --> TG
    UC_invoice --> TG
    UC_confirm_pay --> TG
    UC_cancel_inv --> TG
    UC_simulate --> TG
    UC_webhook --> TG

    UC_ai_reply -. extend .-> UC_reply
    UC_extract -. extend .-> UC_create_deal
    UC_activate -. extend .-> UC_users
    UC_payment -. include .-> UC_search
```

## Actor to use cases and screens

| # | Use case | Actor | Screen | AI / Telegram | Notes |
|---|---|---|---|---|---|
| 1 | Write to the bot | Client (Telegram) | Telegram | Telegram | Client never logs in to the CRM; text, photos and files arrive in the Inbox |
| 2 | Sign up (stays inactive) | New staff user | /signup |  | Creates an inactive manager account; login is refused until an Admin activates it |
| 3 | Log in | Manager | /login |  |  |
| 4 | Reply to client | Manager | /inbox | Telegram | Sent through the Telegram Bot API; delivery status is shown |
| 5 | Get AI reply draft | Manager | /inbox, AI reply button | AI service | Draft only; the manager edits and sends |
| 6 | Send photo or file | Manager | /inbox, attach button | Telegram | Photo or file up to 4 MB, sent as photo or document |
| 7 | Take an unassigned chat | Manager | /inbox |  | A manager can only take an unassigned chat |
| 8 | Create deal from chat | Manager | /inbox, contact panel |  | Opens the deal form (course, stage, price, trial date); owner is the current user |
| 9 | Extract deal fields | Manager | /inbox, AI panel | AI service | AI suggests course, days, time; nothing changes until the manager presses the button |
| 10 | Manage contacts, tags, CSV | Manager | /contacts, /contacts/[id] |  | Create, edit, bulk actions, tags, CSV import and export; delete is Head+ |
| 11 | Move deal in pipeline | Manager | /deals (board) |  | Drag and drop or stage select; lost needs a reason |
| 12 | Manage deals and notes | Manager | /deals/[id] |  | Edit, notes, tasks, duplicate; delete is Head+ |
| 13 | Manage tasks | Manager | /tasks |  | Managers assign tasks only to themselves |
| 14 | Search records | Manager | Ctrl+K, /search |  | Contacts, deals, courses, groups, messages, tasks, notes |
| 15 | Issue invoice | Manager | /inbox, Invoice button | Telegram | Sent to the client's chat with the payment details |
| 16 | Confirm payment | Manager | /inbox, invoice row | Telegram | One database transaction: payment, lessons, invoice paid, deal to Paid; no new deal is created |
| 17 | Cancel or resend invoice | Manager | /inbox, invoice row | Telegram | Pending invoices only; paid and cancelled are final |
| 18 | Register payment manually | Manager | /payments |  | Payment of a client the user can see; lessons are added by a trigger |
| 19 | View dashboard | Manager | /dashboard |  | A manager sees own numbers, Head and Admin the whole organization |
| 20 | Ask analytics question | Manager | /dashboard | AI service | Plain-language question, answered by one of 5 predefined SQL functions |
| 21 | Contact summary, churn risk | Manager | /contacts/[id] | AI service | AI explains database facts: summary and churn risk |
| 22 | Profile, language, password | Manager | /settings |  | Profile, language, password |
| 23 | See notifications | Manager | Bell in the header |  | New message, assignment, invoice paid; written by triggers |
| 24 | Assign conversations | Head of sales | /inbox |  | Head or Admin assigns a conversation to a manager |
| 25 | Mark attendance | Head of sales | /groups/[id], Attendance tab |  | Head and Admin only: each present mark takes one lesson (trigger) |
| 26 | Manage groups, lessons | Head of sales | /groups |  | Create, edit, delete groups; add students; set or move the lessons balance |
| 27 | Edit payments | Head of sales | /payments |  | Head and Admin |
| 28 | Delete contacts and deals | Head of sales | /contacts, /deals |  | Head and Admin |
| 29 | Manage message templates | Head of sales | /inbox composer |  | Head and Admin manage reply templates |
| 30 | Manage tags | Head of sales | /admin/tags |  | Head and Admin manage the tag catalogue |
| 31 | Simulate incoming message | Head of sales | /inbox, Simulate button | Telegram | Demo plan B; only when ALLOW_SIMULATE is set in production |
| 32 | Manage users and roles | Admin | /admin/users |  | Create, edit role, deactivate, reset password, delete |
| 33 | Activate new users | Admin | /admin/users |  | Switches a self-registered user to active |
| 34 | Manage courses | Admin | /courses |  | Create, edit, archive, delete |
| 35 | Configure pipeline stages | Admin | /admin/stages |  | Funnel stages, order, won and lost |
| 36 | Organization and AI profile | Admin | /admin/organization |  | Organization data, AI profile text, payment details |
| 37 | Connect Telegram bot | Admin | /admin/telegram | Telegram | Registers the bot webhook |
| 38 | View audit log | Admin | /admin/audit |  | Who changed what, with before and after |
| 39 | Delete payments | Admin | /payments |  | Admin only |
| 40 | Set AI auto-reply schedule | Admin | /admin/auto-reply | AI service | Mode off, schedule or always; at most 30 AI replies per hour |

Head of sales inherits all Manager use cases, and Admin inherits all Head use cases; each use case is listed once, under the lowest role that may do it. AI service and Telegram are secondary actors: the AI service receives masked transcript text and returns a draft or a choice among 5 predefined SQL functions; Telegram delivers updates to the webhook and outbound messages to clients.
