# OquCRM: use-case overview

The formal diagram is `docs/defense/use-case.puml` (PlantUML). This file gives a Mermaid approximation for quick viewing, and the actor to use-case table.

Notation: `<<extend>>` means the optional use case adds behaviour to the base use case (Get AI reply suggestion extends Reply to client). `<<include>>` means the base use case always needs the included one (Register payment includes Search records, because a payment must be linked to a contact or deal). Head of Sales and Admin inherit all use cases of Manager (generalization).

```mermaid
flowchart LR
    Client(["Client (Telegram)"])
    Manager(["Manager"])
    Head(["Head of Sales"])
    Admin(["Admin"])
    AI(["AI Service"])
    TG(["Telegram"])

    Head -. inherits .-> Manager
    Admin -. inherits .-> Manager

    subgraph OquCRM
        UC_WriteBot([Write to bot])
        UC_Reply([Reply to client])
        UC_AIReply([Get AI reply suggestion])
        UC_CreateDeal([Create deal from chat])
        UC_MoveDeal([Move deal in pipeline])
        UC_Contacts([Manage contacts])
        UC_Tasks([Manage tasks])
        UC_Search([Search records])
        UC_Attendance([Mark attendance])
        UC_Payment([Register payment])
        UC_Dashboard([View analytics dashboard])
        UC_Ask([Ask analytics question])
        UC_Users([Manage users and roles])
        UC_Stages([Configure pipeline stages])
        UC_Audit([View audit log])
        UC_Lang([Switch language])
        UC_Login([Log in])
    end

    Client --> UC_WriteBot
    UC_WriteBot --> TG
    UC_Reply --> TG

    Manager --> UC_Reply
    Manager --> UC_CreateDeal
    Manager --> UC_MoveDeal
    Manager --> UC_Contacts
    Manager --> UC_Tasks
    Manager --> UC_Search
    Manager --> UC_Attendance
    Manager --> UC_Payment
    Manager --> UC_Dashboard
    Manager --> UC_Ask
    Manager --> UC_Lang
    Manager --> UC_Login

    Admin --> UC_Users
    Admin --> UC_Stages
    Admin --> UC_Audit

    UC_AIReply --> AI
    UC_CreateDeal --> AI
    UC_Ask --> AI

    UC_AIReply -. extend .-> UC_Reply
    UC_Payment -. include .-> UC_Search
```

## Actor to use cases

| Actor | Use cases | Notes |
|---|---|---|
| Client (Telegram) | Write to bot | Sends messages to the bot; never logs in to the CRM |
| Manager | Reply to client, Get AI reply suggestion (extends Reply), Create deal from chat, Move deal in pipeline, Manage contacts, Manage tasks, Search records, Mark attendance, Register payment, View analytics dashboard, Ask analytics question, Switch language, Log in | Sees only own contacts, deals and tasks (RLS: owner_id / assignee_id = auth.uid()) |
| Head of Sales | All Manager use cases (inherited) | Sees the whole organization (RLS: is_head_or_admin) |
| Admin | All Manager use cases (inherited), Manage users and roles, Configure pipeline stages, View audit log | Writes to courses and pipeline_stages; reads audit_log (RLS) |
| AI Service (secondary) | Get AI reply suggestion, Create deal from chat, Ask analytics question | Receives transcript text only; output is a draft or a choice from predefined queries |
| Telegram (secondary) | Write to bot, Reply to client | Delivers inbound updates to the webhook and outbound messages to clients |
