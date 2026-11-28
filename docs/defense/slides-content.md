# OquCRM: slide content (12 slides, English)

Exam theme: *A CRM system with AI features for communication and analytics.* Product: OquCRM, for education centers in Kazakhstan.

Facts below come from the finished repository (migrations, server actions, `scripts/`, `docs/AI.md`, `docs/TELEGRAM.md`). Competitor facts are from `docs/RESEARCH.md`. Items that need a live run (for example the Telegram round trip with a real phone) are marked on slide 11. Only the student name and group on slide 1 must still be typed in.

---

## Slide 1: Title

**OquCRM: A CRM System with AI Features for Communication and Analytics in Education Centers**

- Course: Basics of Information Systems
- Student: (type your name and group)
- Stack: Next.js 16, Supabase (Postgres + RLS + Realtime), Telegram Bot API, Claude API
- Size: 20 tables, 85 data-changing server actions, 3 languages
- Languages: English, Russian, Kazakh

**Speaker notes:** Introduce the project and the target customer: private education centers in Kazakhstan. The product name OquCRM comes from the Kazakh word "oqu", meaning study.

---

## Slide 2: Problem

**Education centers lose leads in chats and spreadsheets**

- Parents write to the center in Telegram, WhatsApp and Instagram, and messages get lost between managers
- Lead data is kept in Excel; nobody sees the full history of a client
- Managers reply late and forget trial lessons, so leads drop out of the funnel
- The head of sales has no live view of conversion or revenue
- Typical question: "How many trial lessons did we have in November?" needs a manual count

**Speaker notes:** The problem is the funnel from first message to payment, and it is split across chats and tables. Each lost lead is lost revenue for a small center. This is the problem the system is meant to solve.

---

## Slide 3: Aim and five SMART objectives

**Aim: one CRM where every client message becomes a tracked lead, with AI help for managers**

1. **Functions:** deliver at least 5 working features with create, read, update and delete (contacts, courses, deals, tasks, payments) by the defense date. Delivered: 10 modules and 85 server actions that change data (`docs/defense/functions.md`).
2. **Communication:** an incoming Telegram message appears in the CRM inbox in real time, and a manager can reply from the CRM.
3. **AI:** generate a reply draft in the client's language and extract deal fields from the chat, with a manager confirming every write.
4. **Analytics:** show the sales funnel, conversion and new leads on a dashboard, and answer predefined analytics questions.
5. **Security and languages:** enforce roles on the server with Row Level Security, and provide the interface in English, Russian and Kazakh.

**Speaker notes:** The five objectives map one-to-one to the exam criteria: functions, communication, AI, analytics, and security with multilingual support. Each one is measurable and is checked on the results slide.

---

## Slide 4: Competitors

**Umai CRM already targets the same niche, so we differ on AI assistance and languages**

| | Bitrix24 | Kommo (amoCRM) | Umai CRM (KZ) |
|---|---|---|---|
| Focus | All-in-one platform | Sales through messengers | Education centers in Kazakhstan |
| Free plan | Yes, no user limit, 25 GB | No, 14-day trial | No, 7-day trial |
| Lowest paid price | 13,000 KZT/month for 5 users, excl. VAT | $25 per user/month (Base, from 1 Sep 2026) | 20,000 KZT/month; AI plan 120,000 KZT/month |
| Telegram | Built in (Open Lines) | Built in (bot) | Yes (TG, WA, IG) |
| AI | CoPilot: summaries, auto-fill, scoring | Summaries, reply hints (paid credits) | Auto-reply bot, negativity detection |
| Kazakh UI | Beta | No | Website in KZ; app not verified |
| Weak point for a small center | Heavy, needs an integrator; no groups or attendance | Price per seat in USD; no education entities | AI only on the expensive plan, and as a simple bot |

- Source: RESEARCH.md section 1 (prices and features checked in the research; Umai CRM app not verified)
- Our difference: AI as a manager's assistant (drafts, deal auto-fill, analytics questions), three interface languages, simple setup

**Speaker notes:** Be honest that Umai CRM sells a similar set of features. Our argument is that AI helps the manager and does not replace them, and that all three languages are complete. Price figures are from the research date and may change.

---

## Slide 5: SWOT

**SWOT analysis of OquCRM**

- **Strengths:** education-specific entities (courses, groups, attendance, payments); AI assistant with human confirmation; three languages; role-based access enforced in the database
- **Weaknesses:** a single developer with limited time; only Telegram as a live channel; no mobile app; small pilot data
- **Opportunities:** many small Kazakh education centers without a suitable CRM; Telegram is widely used by parents; AI cost is low with small models
- **Threats:** established players (Bitrix24, Umai CRM) with larger budgets; dependence on third-party APIs (Telegram, Claude, Supabase); changes in messenger policies

**Speaker notes:** The strengths are the education focus and the human-in-the-loop AI. The weaknesses are real and we name them, which the examiners value. Threats are mainly dependence on external services, which is why the demo has an offline fallback.

---

## Slide 6: Use-case diagram (reference)

**Use cases: 5 primary actors, 2 secondary actors and 36 use cases**

- Actors: Client (Telegram), New staff user, Manager, Head of Sales (inherits Manager), Admin (inherits Head)
- Secondary actors: AI Service, Telegram
- Key use cases: Reply to client, Get AI reply suggestion (extends Reply to client), Create deal from chat (extended by AI extraction), Move deal in pipeline, Register payment (includes Search records)
- Admin-only: Activate self-registered users, Manage users and roles, Manage courses, Configure pipeline stages, Connect Telegram bot, View audit log
- Self sign-ups are inactive until an Admin activates them (Admin > Users)
- Diagram source: `docs/defense/use-case.puml` (PlantUML); overview in `docs/defense/use-case.md`

**Speaker notes:** Point to the generalization arrows: Head and Admin reuse Manager's use cases. Point to the extend relation: AI reply is optional and attaches to the normal reply. Only the admin-only use cases are restricted by the database, not just by the interface.

---

## Slide 7: ER diagram (reference)

**Data model: 20 tables and 1 view in third normal form, with keys and relations**

- Entities: organizations, profiles, contacts, deals, courses, pipeline_stages, tasks, conversations, messages, groups, payments and more
- Primary keys on every table; foreign keys such as `deals.contact_id` and `deals.stage_id`
- Many-to-many via junction tables: `contact_tags` and `group_members`
- Every business table carries `org_id` for tenant isolation
- View `member_risk` (churn risk), 9 migrations, audit triggers on 13 tables
- Diagram source: `docs/defense/er-diagram.md`, regenerated from all migrations

**Speaker notes:** The diagram is regenerated from the final migrations, so it matches the database. Explain one many-to-many example: a group has many contacts, and `group_members` also stores the lesson balance for each pair.

---

## Slide 8: Architecture and stack

**Architecture: one Next.js app, Supabase as the database, Telegram and Claude as external services**

- Frontend and server: Next.js 16 App Router with server actions and route handlers
- Data: Supabase Postgres with Row Level Security and Realtime for the inbox and deals
- Messaging: Telegram Bot API webhook (plain `fetch`), secret header checked in constant time, deduplicated by `update_id`; simulator button as fallback (`docs/TELEGRAM.md`)
- AI: Claude API; Haiku 5.5 for extraction, lead temperature and analytics routing, Sonnet 5.5 for reply text and summaries; results cached in `ai_insights`, 60 calls per hour per organization
- UI: shadcn/ui on Base UI, Tailwind 4, next-intl 4.16 with EN, RU and KK locales
- Hosting: Vercel for the app, cloud Supabase, and a local Supabase copy as a fallback
- Offline demo: `AI_DEMO_MODE=mock | cache_only | live` (`docs/AI.md`)

**Speaker notes:** Versions are pinned to what was checked on the research date. The Telegram webhook and AI calls run on the server, so no secret keys reach the browser. Explain the local Supabase fallback in one sentence.

---

## Slide 9: Key features

**Key features: five AI helpers, inbox, search, three languages and roles**

- **AI reply draft** in the client's language (kk, ru, en), streamed into the composer; the manager edits and sends
- **Deal extraction** from the chat (course, child age, budget, days, time, phone) with quotes as evidence; a deal is created only on the click "Create deal"
- **Lead temperature** (hot, warm, cold) with intent and next action
- **Contact summary and churn risk**, explained from database facts (lessons left, attendance, payments)
- **Analytics in plain language:** the model picks one of 5 predefined SQL functions; it never writes SQL
- **Inbox:** Telegram messages in real time, assign, close, templates, retry of failed messages
- **Kanban pipeline:** drag-and-drop deals (New lead, Trial booked, Trial done, Paid, Lost), days in stage
- **Global search (Cmd/Ctrl+K):** contacts, deals, courses and groups, partial and Cyrillic matching (pg_trgm)
- **Education modules:** courses, groups, attendance, payments that add lessons to the balance, churn-risk badge
- **Admin panel:** users (with activation of self sign-ups), stages, tags, templates, organization, Telegram bot, audit log
- **Languages:** EN, RU and KK for all screens, errors, enums and dates; `npm run i18n:check` finds missing keys and hard-coded strings
- **CSV:** import and export of contacts, export of payments

**Speaker notes:** Pick two features for the live demo: the AI reply and the search. For the "functions that change data" criterion, show `docs/defense/functions.md`: 85 server actions in 10 modules. The offline fallback (mock and cache modes) means the AI features work without internet.

---

## Slide 10: Security

**Security: the database enforces roles, not only the interface**

- Row Level Security on all 20 tables (`telegram_updates` has no policies: service role only); a manager sees only own contacts, deals and tasks
- Head and Admin see the whole organization; only Admin changes users, courses, stages and reads the audit log
- Roles are tested automatically: `scripts/rls-test.sql` runs 43 checks as admin, head, two managers and anonymous, in one transaction that rolls back
- A trigger (`protect_profile_columns`) stops users from changing their own role; the organization can never be changed through the API
- Self sign-ups are inactive until an Admin activates them
- Server-side checks in every server action (authenticated user, role and input validation with zod); changes on 13 key tables are written to the audit log by triggers
- Prompt-injection defense: client text is wrapped as transcript data, AI output is a draft only, and analytics uses predefined queries, not generated SQL
- AI privacy: phones and e-mails are masked before sending, only the last 15 messages, no names
- Telegram webhook: secret header compared in constant time, duplicate updates dropped by `update_id`
- Secrets: the service key is used only in the Telegram webhook and admin user actions; keys are kept in environment variables

**Speaker notes:** The key point is that a manager who opens the admin page or asks for another manager's deal gets a refusal from the server, not only a hidden button. For prompt injection, a client can write "ignore instructions", and the system treats it as text, and no deal is created without a manager click.

---

## Slide 11: Results, limitations and future work

**Results against the five objectives**

| Objective | Result |
|---|---|
| Functions (5+ CRUD) | 10 modules, 85 server actions (18 in the admin panel); CSV import and export |
| Communication | Telegram webhook with secret check and dedupe, real-time inbox, replies sent through the Bot API; simulator button as fallback. Round trip with a real phone: confirm in the rehearsal |
| AI | 5 AI features: reply draft in the client's language, deal extraction, lead temperature, summary with churn risk, analytics via predefined SQL; modes live, mock, cache_only |
| Analytics | Dashboard from SQL function `dashboard_stats` (funnel, leads per day and source, revenue by course, top managers); AI questions mapped to 5 SQL functions |
| Security and languages | RLS test with 43 checks (`scripts/rls-test.sql`); EN, RU, KK with 17 message namespaces per language and a checker (`scripts/i18n-check.ts`) |

- **Limitations:** only Telegram as a live channel; no WhatsApp or Instagram; no real payments (Kaspi); AI answers depend on API availability (offline mock mode exists); unassigned conversations are visible to all organization members by design; Telegram long polling is not implemented (webhook or simulator)
- **Future work:** Kazakh translation review by a native speaker, group attendance alerts, weekly AI report, web chat widget, WhatsApp and Instagram channels

**Speaker notes:** Be direct about limitations: the examiners reward honest scope, and each limitation is a clear next step. The RLS and i18n scripts can be run live if asked.

---

## Slide 12: Demo and questions

**Live demo: one manager's day, then questions**

1. Log in as a manager; open the dashboard
2. Send a message to the Telegram bot; watch it appear in the inbox
3. Generate an AI reply draft; create a deal from the chat
4. Move the deal on the kanban board; search "Aidar"
5. Switch EN, RU and KK; log in as admin and show that the manager cannot open `/admin`
6. Backup: recorded video, the button "Simulate incoming message", and `AI_DEMO_MODE=mock`

**Speaker notes:** The demo follows the six-minute script in `docs/defense/demo-script.md`. Finish with the questions, and keep the answers in `docs/defense/qa-cheatsheet.md` ready.
