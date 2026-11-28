# OquCRM: 6-minute demo script

Source: `docs/PLAN.md` section 6, story "Aliya, a manager at an education center, starts her day".

UI labels below are taken from `messages/ru/*.json` (Russian, the default language) with the English text from `messages/en/*.json` in brackets. Routes are real routes of the app (`src/app/[locale]/(app)/**`). Not clicked through in a browser by the author of this file: rehearse once.

## Before the demo (checklist)

- [ ] Local stack up: `npx supabase start`, then `npm run reset` (= `supabase db reset` + seed) so the data is the same as in this script
- [ ] App running: `npm run dev` (http://localhost:3000) or the Vercel deployment with cloud Supabase awake
- [ ] Browser profiles already logged in, one per role: admin, head, manager (aliya)
- [ ] Telegram: bot token and `TELEGRAM_WEBHOOK_SECRET` set, webhook registered in `/admin/telegram` (button "Зарегистрировать вебхук" [Register webhook]); phone on mobile data, not venue Wi-Fi
- [ ] AI mode chosen: `AI_DEMO_MODE=live` with a key, or `mock` (works offline, results tagged "демо"), or `cache_only` after running each AI feature once
- [ ] Simulator available: always on in `npm run dev`; in production set `ALLOW_SIMULATE=1`
- [ ] Recorded video (backup) and the same app on local Supabase, both tested

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@oqu.kz | demo1234 |
| Head of Sales | head@oqu.kz | demo1234 |
| Manager (Aliya) | aliya@oqu.kz | demo1234 |
| Manager (Dias) | dias@oqu.kz | demo1234 |

Local seed accounts for the demo only. The login page also lists them ("Демо-аккаунты (пароль: demo1234)").

## Script

Sidebar items (ru / en): Дашборд / Dashboard, Входящие / Inbox, Контакты / Contacts, Сделки / Deals, Задачи / Tasks, Курсы / Courses, Группы / Groups, Оплаты / Payments, Админ-панель / Admin (admin only), Настройки / Settings.

| Time | Step | Exact actions | What to say |
|---|---|---|---|
| 0:00 to 0:30 | 1. Manager login and dashboard | Open `/ru/login` (or `/en/login`), sign in as aliya@oqu.kz with the button "Войти" [Sign in]. The page `/dashboard` opens: cards "Новые лиды" [New leads], "Конверсия лид → оплата", "Выручка", "Записей на пробное", "Просроченные задачи", "Непрочитанные чаты"; block "Мои задачи на сегодня". | "Aliya starts her day. She sees new leads and conversion without asking anyone. As a manager she sees only her own data." |
| 0:30 to 1:30 | 2. Client writes in Telegram | On the phone send the bot a message in Kazakh (for example a question about the English course price). On the laptop open `/inbox` ("Входящие"): the new conversation is at the top without a reload, toast "Новое сообщение от {name}". Open it, then "Карточка контакта" [Contact card] on the right shows the contact and the deal. In plan B use the button "Имитировать входящее" [Simulate incoming message] (see below). | "The message arrives in real time. The contact and a deal in the first stage were created automatically." |
| 1:30 to 2:45 | 3. AI assistant | In the conversation press **"AI-ответ"** [AI reply]; the text streams into the composer ("Напишите ответ…"). Edit one word, press **"Отправить"** [Send]. The reply arrives on the phone. Open the panel "AI: данные для сделки из чата" [AI: deal data from chat]: course, child age, budget, days, time, phone with quotes ("Цитата из чата"). Press **"Создать сделку"** [Create deal]; toast "Сделка создана". Point to the lead badge (Горячий / Тёплый / Холодный) and the hint "AI только предлагает. Данные меняются, только когда вы нажимаете кнопку." | "AI writes a draft in the client's language; the manager edits and sends. Nothing is saved or sent without a click." |
| 2:45 to 3:30 | 4. Kanban | Open `/deals` ("Сделки"), view "Доска" [Board]. Drag the deal between stages: "Новая заявка" [New lead], "Пробное записано" [Trial booked], "Пробное прошло" [Trial done], "Оплачено" [Paid], "Потеряно" [Lost]. Moving to "Потеряно" asks "Почему сделка потеряна?". Go back to `/dashboard` to show the funnel changed. | "Each move updates the funnel and the dashboard. The card shows days in stage." |
| 3:30 to 4:00 | 5. Global search | Press Ctrl+K (Cmd+K on Mac) or click the search field. Type "Aidar" (or a part of a name or a phone number). Grouped results: "Контакты", "Сделки", "Курсы", "Группы". Enter opens the record; "Все результаты по запросу" opens `/search`. | "Search covers four entity types and works with partial names and Cyrillic." |
| 4:00 to 4:30 | 6. Language switch | Use the language switcher in the header: English, Русский, Қазақша. Show the dashboard and a deal card in each language. | "Every screen, error and date is translated; a checker script finds missing keys." |
| 4:30 to 5:30 | 7. Admin and roles | Log out. Log in as admin@oqu.kz. Open "Админ-панель" [Admin] (`/admin`). Tabs: "Обзор", "Пользователи" [Users], "Этапы воронки", "Теги", "Шаблоны сообщений", "Организация", "Журнал аудита" [Audit log], "Telegram". In "Пользователи": "Добавить пользователь" [Add user]; change a role; show the switch "Активен" [Active] (a self-registered user stays inactive until the admin turns it on). Show the table "Права ролей" [Role rights]. Open "Журнал аудита": the change just made is listed with "Было" / "Стало". Log out, log in as aliya@oqu.kz and open `/admin` by typing the address: redirect to the dashboard with the banner "У вас нет доступа к этой странице." Open a deal URL of another manager (`/deals/<id>`, take the id from the admin session): page "not found". | "Access is enforced on the server and in the database (RLS). The manager cannot see the admin panel or another manager's deal. 53 automatic RLS checks cover this." |
| 5:30 to 6:00 | 8. Summary | Return to the slides, slide 3 (objectives) and slide 11 (results). Name which objectives the demo covered. Mention `docs/defense/functions.md`: 99 data-changing server actions (103 in total). | "Here is what was shown against each objective." |

## Plan B (if something fails)

| Problem | Action |
|---|---|
| Telegram does not respond or the webhook is down | Log in as head or admin, open `/inbox`, press **"Имитировать входящее"** [Simulate incoming message]. Fill "Имя клиента", "Язык клиента", "Сообщение", press "Отправить как клиент" [Send as client]. It runs the same handler as the webhook (endpoint `/api/dev/simulate`); the chat has channel "Симуляция" and replies are stored as sent. Say: "I simulate the incoming message, the same code path runs." Manager accounts do not see this button: do it from the head session in another tab. |
| Claude API is slow or unavailable | The reply feature inserts a template reply automatically ("AI недоступен, вставлен шаблонный ответ", tag "шаблон"). Or restart with `AI_DEMO_MODE=mock` (offline deterministic AI, tag "демо") or `AI_DEMO_MODE=cache_only` (only saved results from `ai_insights`). Details: `docs/AI.md`. |
| AI limit message "Достигнут лимит AI (60 запросов в час)" | Switch to `AI_DEMO_MODE=mock`; mock mode has no limit. |
| No internet at the venue | Run the app on the laptop with local Supabase (`npx supabase start`, `npm run dev`), `AI_DEMO_MODE=mock`, and the simulator for Telegram. |
| Data was changed or broken during the demo | `npm run reset` restores the seed data (resets the local database and re-runs the seed script). |
| Everything fails | Play the recorded video (on the laptop and on the USB stick), then show the code in the repository and the ER and use-case diagrams. |
| Browser session expired | Keep one tab per role logged in before the demo; if needed, re-login with the password above (no new accounts). |

## Timing rule

If the demo runs over 5:45, skip step 6 (language switch) and show only one language. Keep step 7 (roles): it is the most valuable part for the security criterion.
