# OquCRM: ER diagram

Generated from `supabase/migrations/20261127000001_core.sql` (core schema, 20 tables; `telegram_updates` is included as a standalone table). Keys: `PK` primary key, `FK` foreign key. Cardinalities follow the NOT NULL / nullable rules of the migration: a nullable FK gives `o` (zero or one), a NOT NULL FK gives `|` (exactly one).

`auth.users` (Supabase Auth) is not a table of this project. `profiles.id` references it (PK and FK), but it is not drawn.

```mermaid
erDiagram
    organizations ||--o{ profiles : "has members"
    organizations ||--o{ contacts : "scopes"
    organizations ||--o{ tags : "scopes"
    organizations ||--o{ courses : "scopes"
    organizations ||--o{ pipeline_stages : "scopes"
    organizations ||--o{ deals : "scopes"
    organizations ||--o{ tasks : "scopes"
    organizations ||--o{ notes : "scopes"
    organizations ||--o{ conversations : "scopes"
    organizations ||--o{ messages : "scopes"
    organizations ||--o{ message_templates : "scopes"
    organizations ||--o{ groups : "scopes"
    organizations ||--o{ group_members : "scopes"
    organizations ||--o{ attendance : "scopes"
    organizations ||--o{ payments : "scopes"
    organizations ||--o{ ai_insights : "scopes"
    organizations |o--o{ audit_log : "scopes"

    profiles |o--o{ contacts : "owns"
    profiles |o--o{ deals : "owns"
    profiles |o--o{ tasks : "assigned to"
    profiles |o--o{ tasks : "created"
    profiles |o--o{ notes : "writes"
    profiles |o--o{ conversations : "assigned to"
    profiles |o--o{ messages : "sends"
    profiles |o--o{ payments : "records"
    profiles |o--o{ ai_insights : "requests"
    profiles |o--o{ audit_log : "acts in"

    contacts ||--o{ deals : "has"
    contacts |o--o{ tasks : "has"
    contacts |o--o{ notes : "has"
    contacts ||--o{ conversations : "has"
    contacts ||--o{ contact_tags : "tagged with"
    contacts ||--o{ group_members : "enrolled in"
    contacts ||--o{ attendance : "attends"
    contacts ||--o{ payments : "pays"
    contacts |o--o{ ai_insights : "subject of"

    tags ||--o{ contact_tags : "applied as"

    courses |o--o{ deals : "interest in"
    courses ||--o{ groups : "taught as"
    pipeline_stages ||--o{ deals : "holds"
    deals |o--o{ tasks : "has"
    deals |o--o{ notes : "has"
    deals |o--o{ payments : "paid by"

    conversations ||--o{ messages : "contains"
    conversations |o--o{ ai_insights : "analysed by"

    groups ||--o{ group_members : "has"
    groups ||--o{ attendance : "records"
    groups |o--o{ payments : "credited to"

    organizations {
        uuid id PK
        text name
        text slug UK
        text telegram_bot_username
        text default_locale
        text ai_profile
        timestamptz created_at
    }

    profiles {
        uuid id PK, FK
        uuid org_id FK
        text full_name
        text email
        text phone
        app_role role
        text locale
        bool is_active
        timestamptz created_at
    }

    contacts {
        uuid id PK
        uuid org_id FK
        uuid owner_id FK
        text full_name
        text phone
        text email
        text source
        text status
        bigint telegram_chat_id UK "unique per org_id"
        text telegram_username
        text language_code
        date birth_date
        text notes
        timestamptz created_at
        timestamptz updated_at
    }

    tags {
        uuid id PK
        uuid org_id FK
        text name UK "unique per org_id"
        text color
    }

    contact_tags {
        uuid contact_id PK, FK
        uuid tag_id PK, FK
    }

    courses {
        uuid id PK
        uuid org_id FK
        text name
        text description
        text level
        int price_kzt
        int lessons_per_month
        bool is_active
        timestamptz created_at
    }

    pipeline_stages {
        uuid id PK
        uuid org_id FK
        text code
        text name
        int position
        text color
        bool is_won
        bool is_lost
    }

    deals {
        uuid id PK
        uuid org_id FK
        uuid contact_id FK
        uuid course_id FK
        uuid stage_id FK
        uuid owner_id FK
        text title
        int amount_kzt
        timestamptz trial_at
        float position
        text lost_reason
        timestamptz closed_at
        timestamptz created_at
        timestamptz updated_at
    }

    tasks {
        uuid id PK
        uuid org_id FK
        uuid deal_id FK
        uuid contact_id FK
        uuid assignee_id FK
        uuid created_by FK
        text title
        text description
        timestamptz due_at
        text priority
        bool done
        timestamptz done_at
        timestamptz created_at
    }

    notes {
        uuid id PK
        uuid org_id FK
        uuid contact_id FK
        uuid deal_id FK
        uuid author_id FK
        text body
        timestamptz created_at
    }

    conversations {
        uuid id PK
        uuid org_id FK
        uuid contact_id FK
        uuid assignee_id FK
        text channel UK "unique with contact_id"
        text status
        timestamptz last_message_at
        text last_message_preview
        int unread_count
        timestamptz created_at
    }

    messages {
        uuid id PK
        uuid org_id FK
        uuid conversation_id FK
        uuid sender_id FK
        text direction
        text body
        bigint tg_message_id
        text status
        text error
        timestamptz created_at
    }

    message_templates {
        uuid id PK
        uuid org_id FK
        text title
        text body
        text language
        timestamptz created_at
    }

    telegram_updates {
        bigint update_id PK
        timestamptz received_at
    }

    groups {
        uuid id PK
        uuid org_id FK
        uuid course_id FK
        text name
        text teacher_name
        text schedule
        int capacity
        date start_date
        bool is_active
        timestamptz created_at
    }

    group_members {
        uuid group_id PK, FK
        uuid contact_id PK, FK
        uuid org_id FK
        int lessons_left
        timestamptz joined_at
    }

    attendance {
        uuid id PK
        uuid org_id FK
        uuid group_id FK
        uuid contact_id FK
        date lesson_date UK "unique with group_id, contact_id"
        bool present
        timestamptz created_at
    }

    payments {
        uuid id PK
        uuid org_id FK
        uuid contact_id FK
        uuid deal_id FK
        uuid group_id FK
        uuid created_by FK
        int amount_kzt
        text method
        int lessons_added
        timestamptz paid_at
        text note
        timestamptz created_at
    }

    ai_insights {
        uuid id PK
        uuid org_id FK
        uuid conversation_id FK
        uuid contact_id FK
        uuid created_by FK
        text kind
        text input_hash
        text model
        jsonb output
        text status
        timestamptz created_at
    }

    audit_log {
        bigint id PK
        uuid org_id FK
        uuid actor_id FK
        text action
        text entity
        text entity_id
        jsonb details
        timestamptz created_at
    }
```

## Entity and purpose

| Entity | Purpose | Keys |
|---|---|---|
| organizations | Tenant: one education center, its bot username and AI profile text | PK id |
| profiles | Staff account linked to Supabase Auth; holds `role` (admin, head, manager) | PK id (= auth user), FK org_id |
| contacts | Client or student (lead, student, parent, former), created from Telegram or by hand | PK id, FK org_id, owner_id |
| tags | Org-wide labels for contacts | PK id, FK org_id, UK (org_id, name) |
| contact_tags | Junction: which tags a contact has (M:N) | PK (contact_id, tag_id), FK both |
| courses | Course catalogue with price and lessons per month | PK id, FK org_id |
| pipeline_stages | Kanban stages of the sales funnel; `code` maps to translated labels | PK id, FK org_id |
| deals | Sales opportunity: contact, course, stage, owner, trial date, amount | PK id, FK org_id, contact_id, course_id, stage_id, owner_id |
| tasks | To-do with due date, linked to a deal or a contact, assigned to a profile | PK id, FK org_id, deal_id, contact_id, assignee_id, created_by |
| notes | Free-text note on a contact or a deal (at least one of the two is set) | PK id, FK org_id, contact_id, deal_id, author_id |
| conversations | One chat thread per contact and channel, with assignee and unread counter | PK id, FK org_id, contact_id, assignee_id |
| messages | Single message in a conversation, inbound or outbound, with delivery status | PK id, FK org_id, conversation_id, sender_id |
| message_templates | Reusable reply texts per language | PK id, FK org_id |
| telegram_updates | Processed Telegram `update_id` values; prevents duplicate processing (service role only) | PK update_id |
| groups | Education group: course, teacher, schedule, capacity (P1) | PK id, FK org_id, course_id |
| group_members | Junction: contact enrolled in a group, with remaining lesson balance (M:N, P1) | PK (group_id, contact_id), FK both, org_id |
| attendance | Presence of a contact in a group on a lesson date (P1) | PK id, FK org_id, group_id, contact_id, UK (group_id, contact_id, lesson_date) |
| payments | Money received from a contact, optionally for a deal or group; adds lessons to the group balance (P1) | PK id, FK org_id, contact_id, deal_id, group_id, created_by |
| ai_insights | Cache and log of AI outputs (reply, extract, lead, ...) with input hash and model | PK id, FK org_id, conversation_id, contact_id, created_by |
| audit_log | Record of INSERT/UPDATE/DELETE on key tables, written by triggers (admin read only) | PK id, FK org_id, actor_id |

## Normalization and M:N junctions

- **3NF.** Each non-key attribute depends on the key of its own table. Examples: the stage name lives in `pipeline_stages`, not copied into `deals`; the course name lives in `courses`, and `deals` only stores `course_id`; the contact name lives in `contacts`, and `conversations` only stores `contact_id`. The amount is per deal and per payment, not derived.
- **Many-to-many.** A contact can have many tags and a tag can belong to many contacts. This is resolved by the junction table `contact_tags` with composite PK `(contact_id, tag_id)`. A contact can join many groups and a group has many contacts; this is resolved by `group_members` with PK `(group_id, contact_id)`. The junction row of `group_members` also holds the attribute `lessons_left`. It depends on the pair (group, contact), not on either side alone, which is why it belongs in the junction and not in `contacts` or `groups`.
- **Deliberate denormalization.** `conversations.last_message_preview` and `unread_count`, and `org_id` repeated on child tables, are kept so that inbox lists and RLS checks need no extra joins. These are the only intentional deviations from 3NF.
- **Nullable FKs.** An optional link (for example `tasks.contact_id`) is a nullable FK, so the cardinality is zero or one.
