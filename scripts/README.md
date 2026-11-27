# scripts

## seed.ts

Fills the local database with demo data for the organisation "Oqu Academy" (slug `demo`).

```
npm run seed        # = tsx scripts/seed.ts
npm run reset       # = supabase db reset && tsx scripts/seed.ts
```

Requires a running local Supabase (`npx supabase start`) and `.env.local` with
`NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

The seed is idempotent: it deletes the previous demo rows of the `demo` organisation and all auth users
`*@oqu.kz`, then recreates everything (the random generator is seeded, so data is the same every run).
If the final `delete organization` is rejected by the audit trigger, the organisation row is kept and updated in place.

Created: 1 organisation, 4 users, 5 pipeline stages, 6 courses, 8 groups, 45 contacts, 60 deals, ~30 group
members with attendance for the last 6 lessons, ~36 payments, 30 tasks, 25 notes, 5 tags, 12 message templates
(ru/kk/en), 10 Telegram conversations (including a prompt-injection message for the AI safety demo).

Demo logins (password `demo1234`): `admin@oqu.kz` (admin), `head@oqu.kz` (head), `aliya@oqu.kz`, `dias@oqu.kz` (managers).

`org_id`, `owner_id` and `created_by` are always passed explicitly, because the DB defaults rely on `auth.uid()`
which is empty for the secret client. Payments and attendance triggers change `lessons_left`, so the seed sets the
final balances at the end.

## check-cyrillic.sql

Checks trigram/ILIKE/lower on Cyrillic and Kazakh letters:
`psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f scripts/check-cyrillic.sql`
