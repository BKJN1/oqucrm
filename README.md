# OquCRM

**CRM with AI for education centers in Kazakhstan**: language schools, IT courses for kids, IELTS and UNT prep.
Clients write to the center's Telegram bot. Managers answer from one inbox, move deals on a board, send invoices,
and track groups, attendance and the lessons each student has left. The AI writes reply drafts and pulls facts out
of the chat, but a person makes every decision. The AI answers clients on its own only during the hours the admin
chooses.

Live demo: **https://oqu-crm-gold.vercel.app**. The interface is in Russian, Kazakh and English.

> Exam project, topic A19: "A CRM system with AI features for communication and analytics".

---

## Main flow

```
Telegram message → Inbox (realtime) → AI reply draft → deal on the board → invoice in the chat
→ client sends a receipt → "Paid": payment saved, student added to the group, lessons added, deal won
```

After that, each attendance mark takes one lesson off the student's balance. Database triggers update the
balance, not app code.

## Features

| Module | What it does |
|---|---|
| **Dashboard** | New leads, lead-to-payment conversion, revenue, funnel, leads by day and source, top managers |
| **Inbox** | Telegram chats in real time, photos and documents in both directions (receipts from clients; managers attach files up to 4 MB), reply templates, assignment to a manager, a simulator for offline demos |
| **Contacts** | Leads and students, tags, owner, bulk actions, CSV import and export |
| **Deals** | Kanban board with drag and drop, plus a table; filters, 9 sort options, notes, reasons for lost deals |
| **Tasks** | Follow-ups with an assignee and a due date |
| **Courses / Groups** | Prices, schedule, members, attendance, free seats |
| **Payments / Invoices** | An invoice with payment details is sent to the chat; "Paid" closes the deal in one transaction |
| **Notifications** | A bell with live updates: new message, new assignment, invoice paid |
| **Search** | Ctrl+K across contacts, deals, courses, groups (including weekday names in ru/kk/en), messages, tasks and notes |
| **Admin panel** | Users and roles, pipeline stages, tags, templates, Telegram bot, AI auto-reply schedule, organization, audit log |

### AI (Claude API)

| Feature | Model |
|---|---|
| Reply draft in the client's language (kk / ru / en), with real prices and free seats | Sonnet |
| Pulls course, child's age, budget, days and time from the chat, with quotes as evidence | Haiku |
| Lead temperature (hot / warm / cold), the reason, and the next step | Haiku |
| Contact summary and churn risk, based on facts from the database | Sonnet |
| Analytics questions in plain language: the model picks one of 5 fixed SQL functions and never writes SQL | Haiku |
| **Auto-reply** on the admin's schedule (night, lunch, or always), marked "AI auto-reply", at most 30 per hour | Sonnet |

**AI safety:**
- The AI never writes to the database by itself: a manager confirms every change.
- Client text is passed to the model as data, not as instructions.
- Phone numbers and e-mails are masked before a prompt is built.
- Without an API key, the app runs in an offline mode with predictable answers, so the demo works without internet.

Details: [docs/AI.md](docs/AI.md).

## Roles and security

| Role | Access |
|---|---|
| **Manager** | Only their own contacts, deals, conversations and tasks |
| **Head** | The whole organization; can reassign clients, delete deals, and manage groups, templates and payments |
| **Admin** | Everything a head can do, plus the admin panel |

- Postgres enforces access with **Row Level Security** on all 23 tables; the app does not rely on hiding buttons.
  [`scripts/rls-test.sql`](scripts/rls-test.sql) runs **65 access checks**.
- Every row has an `org_id`, so one center never sees another center's data.
- An **audit log** covers 15 tables: who changed what, with the old and new values as JSON.
- New sign-ups stay inactive until an admin activates them.
- The Telegram webhook checks a secret token and drops duplicate updates.

## Tech stack

- Next.js 16.4 (App Router, server actions), React 19.3, TypeScript
- Supabase: Postgres, Auth, Realtime, Row Level Security
- UI: shadcn/ui on Base UI, Tailwind 4, dnd-kit, Recharts
- next-intl 4, zod 4, Anthropic SDK, Telegram Bot API
- Hosting: Vercel

```
Browser ─► Next.js on Vercel ─► Supabase (Postgres + RLS + Realtime)
                │
Telegram ──webhook──► /api/telegram/webhook
                └──► Claude API (server only)
```

## Run locally

Requirements: Node.js 20.9 or newer, and Docker for the local Supabase.

1. Install and start everything:

   ```bash
   npm install
   npx supabase start          # local Postgres, Auth and Realtime in Docker
   ```

2. Create `.env.local`. Take the Supabase values from `npx supabase status`:

   | Variable | Required | Purpose |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase API URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Public key for the browser |
   | `SUPABASE_SECRET_KEY` | yes | Server only: Telegram webhook, user admin, seed |
   | `AI_DEMO_MODE` | no | `mock` (default without a key), `live` or `cache_only` |
   | `ANTHROPIC_API_KEY` | for `live` | Claude API key |
   | `AI_REPLY_MODEL`, `AI_FAST_MODEL` | no | Override the Sonnet / Haiku models |
   | `TELEGRAM_BOT_TOKEN` | for Telegram | Bot token from @BotFather |
   | `TELEGRAM_WEBHOOK_SECRET` | for Telegram | Secret header that Telegram sends to the webhook |
   | `DEFAULT_ORG_ID` | no | Organization that receives Telegram leads (default: the oldest one) |
   | `ALLOW_SIMULATE` | no | `1` shows the "Simulate incoming message" button in production |

3. Load the database and start the app:

   ```bash
   npm run reset               # apply all migrations and load demo data
   npm run dev                 # http://localhost:3000
   ```

Demo logins (password `demo1234`):
- `admin@oqu.kz` — admin
- `head@oqu.kz` — head
- `aliya@oqu.kz`, `dias@oqu.kz` — managers

The demo data has 45 contacts, 60 deals, 6 courses, 8 groups and 10 Telegram conversations.

### Checks

```bash
npx tsc --noEmit
npm run lint
npm run i18n:check                                   # missing translations in en / ru / kk
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f scripts/rls-test.sql
npm run build
```

## Project structure

```
src/app/[locale]/(app)/   pages and server actions per feature (deals/, inbox/, admin/ ...)
src/app/api/              Telegram webhook and file proxy, AI routes, search, simulator
src/components/           UI per feature; src/components/ui holds the shadcn/Base UI primitives
src/lib/                  Supabase clients, auth helpers, AI (prompts, mock mode), Telegram client
messages/{en,ru,kk}/      translations, one JSON file per namespace
supabase/migrations/      schema, RLS policies, triggers, SQL functions (17 migrations)
scripts/                  seed, RLS test, i18n checker
docs/                     AI, Telegram, deployment guide, defense materials
```

## Documentation

- [docs/AI.md](docs/AI.md): AI features, prompts, safety, offline modes
- [docs/TELEGRAM.md](docs/TELEGRAM.md): bot setup, webhook, simulator
- [docs/DEPLOY.md](docs/DEPLOY.md): step-by-step deployment to Supabase Cloud, Vercel and Telegram (in Russian)
- [docs/defense/](docs/defense/): list of all 105 server actions (101 change data), use-case and ER diagrams, Q&A cheat sheet, demo script

## Known limits

- Telegram is the only live channel; WhatsApp and Instagram are not connected.
- There is no online payment: a manager checks the receipt and presses "Paid".
- There is no mobile app for staff.
- Telegram does not tell bots when a message is read, so a double tick means "the client wrote after this message".
- The demo database is in Frankfurt. A real launch in Kazakhstan would need personal data stored in Kazakhstan.
