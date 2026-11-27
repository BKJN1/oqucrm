# OquCRM: slide content (12 slides, English)

Exam theme: *A CRM system with AI features for communication and analytics.* Product: OquCRM, for education centers in Kazakhstan.

Bracketed text such as `[fill in]` is a placeholder that must be completed after the final test run. Do not present a value that has not been measured.

---

## Slide 1: Title

**OquCRM: A CRM System with AI Features for Communication and Analytics in Education Centers**

- Course: Basics of Information Systems
- Student: [name, group]
- Stack: Next.js 16, Supabase, Telegram Bot API, Claude API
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

1. **Functions:** deliver at least 5 working features with create, read, update and delete (contacts, courses, deals, tasks, payments) by the defense date.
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

**Use cases: 4 primary actors, 2 secondary actors and 17 use cases**

- Actors: Client (Telegram), Manager, Head of Sales (inherits Manager), Admin (inherits Manager)
- Secondary actors: AI Service, Telegram
- Key use cases: Reply to client, Get AI reply suggestion (extends Reply to client), Create deal from chat, Move deal in pipeline, Register payment (includes Search records)
- Admin-only: Manage users and roles, Configure pipeline stages, View audit log
- Diagram source: `docs/defense/use-case.puml` (PlantUML); overview in `docs/defense/use-case.md`

**Speaker notes:** Point to the generalization arrows: Head and Admin reuse Manager's use cases. Point to the extend relation: AI reply is optional and attaches to the normal reply. Only the admin-only use cases are restricted by the database, not just by the interface.

---

## Slide 7: ER diagram (reference)

**Data model: 20 tables in third normal form, with keys and relations**

- Entities: organizations, profiles, contacts, deals, courses, pipeline_stages, tasks, conversations, messages, groups, payments and more
- Primary keys on every table; foreign keys such as `deals.contact_id` and `deals.stage_id`
- Many-to-many via junction tables: `contact_tags` and `group_members`
- Every business table carries `org_id` for tenant isolation
- Diagram source: `docs/defense/er-diagram.md`, generated from the core migration

**Speaker notes:** The diagram is generated from the migration file, so it matches the database. Explain one many-to-many example: a group has many contacts, and `group_members` also stores the lesson balance for each pair.

---

## Slide 8: Architecture and stack

**Architecture: one Next.js app, Supabase as the database, Telegram and Claude as external services**

- Frontend and server: Next.js 16 App Router with server actions and route handlers
- Data: Supabase Postgres with Row Level Security and Realtime for the inbox and deals
- Messaging: Telegram Bot API webhook (plain `fetch`), deduplicated by `update_id`
- AI: Claude API; Haiku 5.5 for field extraction, Sonnet 5.5 for reply text
- UI: shadcn/ui on Base UI, Tailwind 4, next-intl 4.16 with EN, RU and KK locales
- Hosting: Vercel for the app, cloud Supabase, and a local Supabase copy as a fallback

**Speaker notes:** Versions are pinned to what was checked on the research date. The Telegram webhook and AI calls run on the server, so no secret keys reach the browser. Explain the local Supabase fallback in one sentence.

---

## Slide 9: Key features

**Key features: AI assistant, search, languages and roles**

- **AI assistant:** draft reply in the client's language, one-click deal creation from chat, analytics questions from a fixed list
- **Inbox:** Telegram messages appear in real time; manager replies from the CRM
- **Kanban pipeline:** drag-and-drop deals across stages (New, Trial booked, Trial done, Paid, Lost)
- **Global search (Cmd+K):** contacts, deals and courses in grouped results, with partial and Cyrillic matching
- **Admin panel:** users, roles, courses and pipeline stages with create, edit and delete
- **Languages:** EN, RU and KK for all screens, errors, enums and dates

**Speaker notes:** Pick two features for the live demo: the AI reply and the search. The search uses trigram matching, so partial names and phone fragments work. [Confirm the final feature list against the running build before the defense.]

---

## Slide 10: Security

**Security: the database enforces roles, not only the interface**

- Row Level Security on every table; a manager sees only own contacts, deals and tasks
- Head and Admin see the whole organization; only Admin changes users, stages and reads the audit log
- Server-side checks in every server action (authenticated user and input validation with zod)
- Prompt-injection defense: client text is wrapped as transcript data, AI output is a draft only, and analytics uses predefined queries, not generated SQL
- Secrets: the service key is used only in the Telegram webhook and admin actions; keys are kept in environment variables

**Speaker notes:** The key point is that a manager who opens the admin page or asks for another manager's deal gets a refusal from the server, not only a hidden button. For prompt injection, a client can write "ignore instructions", and the system treats it as text, and no deal is created without a manager click.

---

## Slide 11: Results, limitations and future work

**Results against the five objectives**

| Objective | Result |
|---|---|
| Functions (5+ CRUD) | [fill in: number of working features after final test] |
| Communication | [fill in: Telegram round trip tested Y/N, latency] |
| AI | [fill in: reply draft and extraction tested Y/N] |
| Analytics | [fill in: dashboard values checked against seed data Y/N] |
| Security and languages | [fill in: role tests passed Y/N; untranslated strings count] |

- **Limitations:** only Telegram as a live channel; no WhatsApp or Instagram; no real payments (Kaspi); AI answers depend on API availability; unassigned conversations are visible to all organization members by design
- **Future work:** Kazakh translation review by a native speaker, group attendance alerts, churn risk badge, weekly AI report, CSV export, web chat widget

**Speaker notes:** Fill in the table only with values measured on the final build. Be direct about limitations: the examiners reward honest scope, and each limitation is a clear next step.

---

## Slide 12: Demo and questions

**Live demo: one manager's day, then questions**

1. Log in as a manager; open the dashboard
2. Send a message to the Telegram bot; watch it appear in the inbox
3. Generate an AI reply draft; create a deal from the chat
4. Move the deal on the kanban board; search "Aidar"
5. Switch EN, RU and KK; log in as admin and show that the manager cannot open `/admin`
6. Backup: recorded video and the offline simulator button

**Speaker notes:** The demo follows the six-minute script in `docs/defense/demo-script.md`. Finish with the questions, and keep the answers in `docs/defense/qa-cheatsheet.md` ready.
