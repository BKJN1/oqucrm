# OquCRM: use-case overview

The formal diagram is `docs/defense/use-case.puml` (PlantUML). This file gives a Mermaid approximation and the actor to use-case table. Use cases were checked against the real screens in `src/app/[locale]/(app)/**` and the server actions listed in `docs/defense/functions.md`.

Notation: `<<extend>>` means the optional use case adds behaviour to the base use case (Get AI reply suggestion extends Reply to client; Extract deal fields extends Create deal from chat). `<<include>>` means the base use case always needs the included one (Register payment includes Search records, because the payment form picks the contact with a search box). Generalization: Head of Sales inherits all Manager use cases, Admin inherits all Head use cases.

Self-registration: a user who signs up on `/signup` gets an **inactive** manager account (migration `20261127008000_security.sql`). Login is refused with "Account created. An administrator must activate it before you can sign in." until the Admin switches the user to active in **Admin > Users** (action `setUserActive`). Users created by the Admin in the same screen are active at once.

```mermaid
flowchart LR
    Client(["Client (Telegram)"])
    NewUser(["New staff user"])
    Manager(["Manager"])
    Head(["Head of Sales"])
    Admin(["Admin"])
    AI(["AI Service"])
    TG(["Telegram"])

    Head -. inherits .-> Manager
    Admin -. inherits .-> Head

    subgraph OquCRM
        UC_WriteBot([Write to bot])
        UC_Signup([Sign up, account inactive])
        UC_Login([Log in])
        UC_Reply([Reply to client])
        UC_AIReply([Get AI reply suggestion])
        UC_Extract([Extract deal fields from chat])
        UC_CreateDeal([Create deal from chat])
        UC_Contacts([Manage contacts, tags, CSV])
        UC_MoveDeal([Move deal in pipeline])
        UC_Deals([Manage deals and notes])
        UC_Tasks([Manage tasks])
        UC_Search([Search records])
        UC_Attendance([Mark attendance])
        UC_Payment([Register payment])
        UC_Dashboard([View dashboard])
        UC_Ask([Ask analytics question])
        UC_Summary([Contact summary and churn risk])
        UC_Settings([Edit profile, language, password])
        UC_Assign([Assign conversations])
        UC_Groups([Manage groups and lessons balance])
        UC_HeadData([Edit payments, delete contacts and deals])
        UC_Templates([Manage message templates])
        UC_Simulate([Simulate incoming message])
        UC_Activate([Activate self-registered users])
        UC_Users([Manage users and roles])
        UC_Courses([Manage courses])
        UC_Stages([Configure pipeline stages])
        UC_Tags([Manage tags])
        UC_Org([Edit organization and AI profile])
        UC_Webhook([Connect Telegram bot])
        UC_Audit([View audit log])
        UC_DelPayment([Delete payments])
    end

    Client --> UC_WriteBot
    UC_WriteBot --> TG
    UC_Reply --> TG
    UC_Webhook --> TG
    NewUser --> UC_Signup
    UC_Signup -. activated by .-> UC_Activate

    Manager --> UC_Login
    Manager --> UC_Reply
    Manager --> UC_CreateDeal
    Manager --> UC_Contacts
    Manager --> UC_MoveDeal
    Manager --> UC_Deals
    Manager --> UC_Tasks
    Manager --> UC_Search
    Manager --> UC_Attendance
    Manager --> UC_Payment
    Manager --> UC_Dashboard
    Manager --> UC_Ask
    Manager --> UC_Summary
    Manager --> UC_Settings

    Head --> UC_Assign
    Head --> UC_Groups
    Head --> UC_HeadData
    Head --> UC_Templates
    Head --> UC_Simulate

    Admin --> UC_Activate
    Admin --> UC_Users
    Admin --> UC_Courses
    Admin --> UC_Stages
    Admin --> UC_Tags
    Admin --> UC_Org
    Admin --> UC_Webhook
    Admin --> UC_Audit
    Admin --> UC_DelPayment

    UC_AIReply --> AI
    UC_Extract --> AI
    UC_Ask --> AI
    UC_Summary --> AI

    UC_AIReply -. extend .-> UC_Reply
    UC_Extract -. extend .-> UC_CreateDeal
    UC_Simulate -. extend .-> UC_WriteBot
    UC_Activate -. extend .-> UC_Users
    UC_Payment -. include .-> UC_Search
```

## Actor to use cases and screens

| Actor | Use cases | Screen / route | Notes |
|---|---|---|---|
| Client (Telegram) | Write to bot | Telegram | Never logs in to the CRM |
| New staff user | Sign up (account stays inactive) | `/signup` | Cannot log in before an Admin activates the account |
| Manager | Log in; Reply to client, Get AI reply suggestion (extends), Create deal from chat (+ Extract, extends) | `/login`, `/inbox` | Sees only own contacts, deals, tasks and own or unassigned chats (RLS) |
| | Manage contacts, tags, CSV import and export | `/contacts`, `/contacts/[id]` | Delete is Head+ |
| | Move deal in pipeline; Manage deals and notes | `/deals` (Board / Table), `/deals/[id]` | Delete is Head+ |
| | Manage tasks | `/tasks` | Managers assign tasks only to themselves |
| | Search records | Cmd/Ctrl+K, `/search` | contacts, deals, courses, groups |
| | Mark attendance; Register payment | `/groups/[id]` (Attendance tab), `/payments` | Lessons balance changes by trigger |
| | View dashboard; Ask analytics question | `/dashboard` | Own data only for a manager |
| | Contact summary and churn risk | `/contacts/[id]` | AI explains database facts |
| | Edit profile, language, password | `/settings` | |
| Head of Sales | All Manager use cases (inherited) | | Sees the whole organization (RLS: is_head_or_admin) |
| | Assign conversations | `/inbox` | Manager can only take an unassigned chat |
| | Manage groups and lessons balance | `/groups` | Create, edit, delete groups, set or move lessons |
| | Edit payments, delete contacts and deals | `/payments`, `/contacts`, `/deals` | |
| | Manage message templates | `/inbox` composer | |
| | Simulate incoming message | `/inbox` button "Simulate incoming message" | Demo plan B |
| Admin | All Head use cases (inherited) | | Only role with `/admin` |
| | **Activate self-registered users**; Manage users and roles | `/admin/users` | Create, edit role, activate switch, reset password, delete |
| | Manage courses | `/courses` | Create, edit, archive, delete |
| | Configure pipeline stages; Manage tags; Manage templates | `/admin/stages`, `/admin/tags`, `/admin/templates` | |
| | Edit organization and AI profile; Connect Telegram bot | `/admin/organization`, `/admin/telegram` | |
| | View audit log; Delete payments | `/admin/audit`, `/payments` | audit_log is readable by admin only |
| AI Service (secondary) | Reply suggestion, Extract, Ask analytics, Contact summary | | Receives masked transcript text; output is a draft or a choice among 5 predefined SQL functions |
| Telegram (secondary) | Write to bot, Reply to client, Connect bot | | Delivers updates to the webhook and outbound messages to clients |
