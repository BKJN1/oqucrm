# Сценарий для тебя: слайды 7–12, демо руководителя и админа, твои вопросы

Реплики на английском, смысл по-русски. Своими словами, это каркас. Числа, которые можно называть: 23 таблицы, 106 серверных функций (из них 102 меняют данные), 12 модулей, 15 таблиц с журналом изменений, 3 языка, 67 автоматических проверок доступа. Колода из 12 слайдов, они совпадают с этими числами.

Полный список 102 функций по модулям лежит в `guide/Functions-reference.pdf`.

---

## Слайд 1. Cover (≈30 сек)

> Good morning. We present OquCRM, a CRM with AI for education centers in Kazakhstan, for the topic "CRM with AI features for communication and analytics". It is live on Vercel. It has 23 tables, 102 functions that change data, and three languages. My colleague will start with the problem and the market, and I will continue with the design.

Передача ей: «First, Nurlanzhan will explain the problem and the market.»

## Слайд 7. ER (≈1,5 мин)

> This is the core of the data model: 8 of 23 tables. A client, the contact, has conversations, deals and invoices. An invoice can point to a deal, a group and, once paid, to the payment that settled it. Groups and contacts are many-to-many through group_members, which also holds lessons_left, because the balance depends on the pair, student and group. Paid is one transaction: the payment, the lessons, the invoice status and the deal stage change together. Most business tables have org_id, so one center never sees another's data. We design to third normal form, with documented exceptions: lessons_left is a stored balance kept by triggers, and the inbox preview is stored to keep the list fast. The full diagram with 23 tables is in docs/defense/er-diagram.md.

## Слайд 8. Architecture (≈1,5 мин)

> The staff browser talks to a Next.js app on Vercel, Frankfurt, and also directly to Supabase for realtime updates; both go through the user's own session, so the database rules apply. Telegram sends messages to our webhook and the app calls the Bot API to reply. The app queries Supabase Postgres, where Row Level Security enforces access, and sends AI requests to the Claude API from the server. The secret service key is used only where there is no user session: the Telegram webhook, user administration and the auto-reply. If the internet fails we have a local copy of Supabase in Docker.

## Слайды 9–11. Scenario, functions, product (≈3 мин)

**Слайд 9, key scenario:**
> Here is one client from the first message to payment. A Telegram message arrives and a contact, chat and first deal are created. The AI drafts a reply in the client's language with real prices, and the manager sends it. The deal is created from the chat only on a click. The manager issues an invoice in the chat, the client pays and sends a photo of the receipt, the manager checks it and presses Paid. Payment, lessons, invoice status and deal stage change in one database transaction. Auto-reply is the one place where the AI answers by itself, and it is off by default.

**Слайд 10, functions:**
> The course asks for more than five functions, and extra points go to functions that change the database. We count every server action that writes to the database: 102 of 106 in total, in 12 modules. The admin panel has the most, 21, then inbox with invoices, 18, contacts, 17 and deals, 14. On the right: three languages, search over eight result types with Ctrl+K, and an admin panel with create, edit, delete and role-based access. The AI assistant has two functions that write; five more AI features read data and cache results.

**Слайд 11, product:**
> The inbox is the main screen: Telegram messages arrive in real time, the AI drafts a reply and finds course, age and day in the chat. The deals board and the table share one sort with nine options. The dashboard comes from one SQL function and shows a manager only their own numbers; head and admin see the whole center.

## Слайд 12. Security (≈2 мин)

> The key idea: the database enforces roles, not only the interface. All 23 tables have Row Level Security. A script of 67 automated checks runs as admin, head, two managers and anonymous, and passes. 15 tables write every change to an audit log. A manager who opens the admin page is sent back by the server, and cannot read another manager's deal even by calling the API directly. A manager sees only payments of their own clients. Self sign-up creates an inactive account that the admin must activate. Honest limits if asked: names and addresses in free text are not masked before AI calls, and the auto-reply sends without a person reading, so it is off by default.

Слайдов про результаты и демо больше нет: демо показываешь на живом сайте.

---

## Демо: ты руководитель и админ (≈3 мин)

После её части менеджера:
1. Выйти, войти как `head@oqu.kz` / `demo1234`. Дашборд: «The head sees the whole center, the manager only her clients.»
2. AI-аналитика: задать вопрос словами («how many trials in November»). Показать «Understood as…» (выбрана одна из 5 готовых SQL-функций), сверить число с таблицей сделок.
3. Удалить тестовую сделку (только head/admin могут).
4. Войти как `admin@oqu.kz`: админ-панель, сменить роль тестовому пользователю.
5. Войти как менеджер и открыть `/admin`: сервер отказывает. Показать, что кнопка не просто скрыта.
6. Переключить язык EN → RU → KK.

План Б: локальная копия базы на ноутбуке (`npx supabase start`, `npm run dev`), «Имитировать входящее» вместо Telegram, AI в режиме mock.

---

## Твои вопросы (ответы из шпаргалки `qa-cheatsheet.md`, номера там)

| № | Вопрос | Суть ответа в одну фразу |
|---|---|---|
| 2 | Why this architecture? | Один разработчик, неделя: Supabase даёт базу, вход, права и realtime, Next.js интерфейс и серверные действия, своего бэкенда нет. |
| 3 | How do roles work? | Три роли в `profiles.role`, политики RLS через функции `is_admin()` и др. проверяют на сервере, интерфейс только прячет кнопки. |
| 4 | Protection from other organizations? | `org_id` в каждой таблице и в каждой политике, берётся от сессии, не от клиента. |
| 5 | 3NF and M:N? | `contact_tags` и `group_members`; осознанные исключения: `lessons_left`, preview чата, повтор `org_id`. |
| 6 | How does search work? | `search_all`, `security invoker`, `pg_trgm`, 8 типов результата, дни недели на трёх языках. |
| 7, 18, 26 | Telegram webhook, повторы, сбой на середине | Секрет в заголовке, `update_id` как ключ против дублей, при сбое запись удаляется и Telegram повторяет; это не одна транзакция. |
| 8, 24 | AI safety, ночной автоответ | Транскрипт как данные, SQL модель не пишет, e-mail маскируются, автоответ выключен по умолчанию, остаточный риск неверное обещание. |
| 9 | If AI or internet is down | Режимы live / mock / cache_only, локальная база, имитация входящего. |
| 10 | i18n | next-intl, три локали в URL, чекер ключей. |
| 12 | Realtime | 5 таблиц в публикации, SELECT-политики решают, кто что получает. |
| 14, 16 | RLS vs UI | Прямой запрос к API чужой сделки вернёт пусто; `/admin` для менеджера даёт отказ сервера. |
| 17 | Lessons balance | Триггеры на платежах и посещаемости, не код приложения. |
| 19 | Self-registration | Профиль создаётся неактивным, `auth_org_id()` требует `is_active`. |
| 20 | Analytics without SQL by AI | Модель выбирает `query_id` из 5, сервер вызывает готовую функцию. |
| 21 | Audit | `write_audit()` на 15 таблицах, читает только админ. |
| 23 | Invoice paid once | `mark_invoice_paid` блокирует строку, guard-триггер держит правила; отправка в Telegram после транзакции. |
| 27 | How many functions | 106 серверных действий, 102 меняют данные, считали по коду; «функций» не равно 102 независимые фичи, мы называем 12 модулей. |
| бонус | Почему у AI только 2 функции? | Считаем серверные действия, меняющие рабочие данные. Пять AI-возможностей читают данные и пишут только кэш в `ai_insights`, поэтому не входят в счёт. |

Если спросят то, что ты не знаешь: «I did not measure that / I did not verify that, I can show what the code does.» Лучше честная граница, чем выдумка.

## Репетиция
1. Три прогона всей защиты с таймером и передачей слова (1→2, 6→7, демо менеджера→демо руководителя).
2. Один прогон только твоих слайдов 7–12 вслух: ≈ 8,5 минуты вместе.
3. Прогон демо руководителя и админа на живом сайте, потом на локальной копии (план Б).
4. Она задаёт тебе вопросы из таблицы выше вперемешку, ты задаёшь ей её шесть.
