# OquCRM — project rules for coding agents

Exam project: "A CRM system with AI features for communication and analytics" for education centers (KZ).
Plan: `docs/PLAN.md`. Research & version gotchas: `docs/RESEARCH.md`. Read AGENTS.md too (Next 16 docs in node_modules/next/dist/docs).

## Grading (what every change serves)
>5 functionalities (bonus for MORE data-changing functions), multilanguage EN/RU/KK with consistent translation,
search over 2–3 entity types, admin panel with CRUD + role-based access. Slides need use-case + ER diagrams matching the app.

## Stack (pinned — do not upgrade, do not use older APIs)
- Next.js 16.4 App Router, React 19.3, TypeScript. `src/proxy.ts` (NOT middleware.ts). `params`, `searchParams`, `cookies()`, `headers()` are async — always `await`.
- `cacheComponents` is OFF on purpose. Do not enable it, do not add `"use cache"`.
- Supabase via `@supabase/ssr` 0.12: server client `@/lib/supabase/server` (`await createClient()`), browser client `@/lib/supabase/client`, secret client `@/lib/supabase/admin` (bypasses RLS; only webhook / admin actions after `requireRole(["admin"])` / seed).
  On the server use `getClaims()`, never trust `getSession()`.
- next-intl 4.16: locales `en`, `ru` (default), `kk`. Use `Link`, `redirect`, `useRouter`, `usePathname` from `@/i18n/navigation` — never from `next/link` / `next/navigation` (except `notFound`, `useParams`, `useSearchParams`).
- shadcn/ui **base-nova style on Base UI** (`@base-ui/react`), NOT Radix: no `asChild`; compose triggers with the `render` prop,
  e.g. `<DialogTrigger render={<Button />}>Open</DialogTrigger>`. Read the component file in `src/components/ui/` before using it.
  Add components with `npx shadcn@4.23.1 add <name> --yes`. Toasts: `import { toast } from "sonner"`.
- Tailwind 4 (no tailwind.config.js). Icons: `lucide-react`. Charts: `recharts`. DnD: `@dnd-kit/core` + `@dnd-kit/sortable`.
- Validation: `zod` v4 (`z.email()`, `z.flattenError`).
- AI: `@anthropic-ai/sdk` only in server code (`src/lib/ai/*`, `import "server-only"`).

## Conventions
- Pages: `src/app/[locale]/(app)/<feature>/page.tsx`. Start every page with
  `const { locale } = await params; setRequestLocale(locale); const user = await requireUser();` (or `requireRole([...])`).
  Use `<PageHeader>` from `@/components/shell/page-header`.
- Server actions: `src/app/[locale]/(app)/<feature>/actions.ts` with `"use server"`. Every action:
  1) `await requireUser()` / `requireRole([...], { mode: "throw" })`, 2) zod-parse input, 3) use the user-scoped client (RLS!),
  4) wrap in `runAction()` from `@/lib/action` and return `ActionResult`, 5) `revalidatePath(...)`.
  UI shows errors with `t(\`errors.${res.error}\`)`.
- DB: `org_id` and `owner_id`/`created_by` have DB defaults (`auth_org_id()`, `auth.uid()`) — do not pass org_id from the client.
  Roles are enforced by RLS (see `supabase/migrations/20261127000001_core.sql`). UI hiding is cosmetic only.
- Migrations: new file per work package: `supabase/migrations/2026112700XXXX_<feature>.sql`. Never edit the core migration.
  Apply locally with `npx supabase db reset` (re-runs seed) or `npx supabase migration up`.
- i18n: messages are split per namespace in `messages/<locale>/<namespace>.json` (list in `src/i18n/routing.ts`).
  A feature only edits ITS namespace file(s) in all three locales (en, ru, kk). **No hard-coded UI strings.**
  Shared words live in `common`, enum labels in `enums` (stage codes, roles, sources, priorities, payment methods...), errors in `errors`.
  Kazakh must be real Kazakh (Cyrillic with ә, ғ, қ, ң, ө, ұ, ү, һ, і), not Russian.
  Dates/numbers: `useFormatter()` / `getFormatter()` from next-intl (time zone Asia/Almaty).
- Shared files are owned by the orchestrator: `src/proxy.ts`, `src/lib/**`, `src/i18n/**`, `src/components/ui/**`,
  `src/components/shell/**`, `src/app/[locale]/layout.tsx`, `src/app/[locale]/(app)/layout.tsx`, the core migration, `common/enums/errors/nav` messages.
  If you truly need a change there, keep it minimal and mention it in your report.
- Before finishing: `npx tsc --noEmit` and `npx eslint <your files>` must pass.

## Local dev
- Supabase local stack in Docker: `npx supabase start` / `status` / `db reset`. Studio http://127.0.0.1:54323.
- `npm run dev` → http://localhost:3000. Demo users (password `demo1234`): admin@oqu.kz, head@oqu.kz, aliya@oqu.kz, dias@oqu.kz.
