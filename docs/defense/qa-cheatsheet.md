# OquCRM: Q&A cheat sheet (EN with RU translation)

Answers describe the design in `docs/PLAN.md` and the core migration `supabase/migrations/20261127000001_core.sql`. Points marked [verify] depend on the final build and must be checked before the defense.

---

## 1. What is a CRM, and how is it different from an ERP?

**EN:** CRM (Customer Relationship Management) manages interactions with clients and the sales funnel: leads, contacts, deals, tasks and communication history. ERP (Enterprise Resource Planning) manages the company's internal resources: accounting, warehouse, payroll and production. OquCRM is a CRM because it tracks clients from the first Telegram message to payment, and it does not do accounting or payroll.

**RU:** CRM (управление взаимоотношениями с клиентами) ведёт работу с клиентами и воронку продаж: лиды, контакты, сделки, задачи и историю общения. ERP (планирование ресурсов предприятия) управляет внутренними ресурсами компании: бухгалтерией, складом, зарплатой и производством. OquCRM является CRM, потому что ведёт клиента от первого сообщения в Telegram до оплаты, а бухгалтерию и зарплату не считает.

---

## 2. Why is this architecture chosen?

**EN:** The team has one developer and seven days, so we avoid building our own backend. Supabase gives Postgres, authentication, Row Level Security and Realtime; Next.js gives the UI and server actions in one project; Vercel hosts it. Telegram is reached with plain `fetch`, which is about 40 lines. The result is one codebase and no separate API server to maintain.

**RU:** Команда состоит из одного разработчика и работает семь дней, поэтому свой бэкенд не пишем. Supabase даёт Postgres, аутентификацию, Row Level Security и Realtime; Next.js даёт интерфейс и серверные действия в одном проекте; Vercel его хостит. Telegram подключён через обычный `fetch`, это около 40 строк. Итог: один код и без отдельного API-сервера.

---

## 3. How do roles work, and where is access checked?

**EN:** There are three roles: admin, head and manager. The role is stored in `profiles.role`. Row Level Security policies call helper functions such as `auth_org_id()` and `is_head_or_admin()`, and those check the role on the database side. A manager sees a contact or deal only if `owner_id = auth.uid()`; head and admin see the whole organization. The interface hides buttons only for convenience; the database is the real check. Users cannot change their own role, because the `protect_profile_columns` trigger blocks it for non-admins.

**RU:** Есть три роли: admin, head и manager. Роль хранится в `profiles.role`. Политики Row Level Security вызывают вспомогательные функции `auth_org_id()` и `is_head_or_admin()`, и они проверяют роль уже в базе. Менеджер видит контакт или сделку только если `owner_id = auth.uid()`; руководитель и админ видят всю организацию. Интерфейс только прячет кнопки; реальная проверка находится в базе. Пользователь не может сменить себе роль: триггер `protect_profile_columns` блокирует это для не-админов.

---

## 4. How is the data protected from other organizations and from the client?

**EN:** Every business table has `org_id`, and every policy checks `org_id = auth_org_id()`, so one center cannot read another's data. The org ID comes from the database default, not from the client. The server uses the user's own session client, so RLS applies. Only the Telegram webhook and admin actions use the secret service key, and it is never sent to the browser. Server actions check the user with `getClaims()` and validate input with zod.

**RU:** В каждой бизнес-таблице есть `org_id`, и каждая политика проверяет `org_id = auth_org_id()`, так что один центр не видит данные другого. `org_id` подставляется базой по умолчанию, а не берётся из клиента. Сервер использует клиент с сессией пользователя, поэтому RLS работает. Секретный ключ используется только в вебхуке Telegram и в админских действиях и никогда не уходит в браузер. Серверные действия проверяют пользователя через `getClaims()` и валидируют ввод через zod.

---

## 5. Why is the database normalized to 3NF? Explain the M:N relations.

**EN:** Each attribute depends only on the key of its own table. The stage name is in `pipeline_stages`, the course name in `courses`, and `deals` stores only `course_id` and `stage_id`. Many-to-many relations use junction tables: `contact_tags` (contact to tag) and `group_members` (contact to group). `group_members` also stores `lessons_left`, which depends on the pair group and contact, so it belongs in the junction table. The only deliberate denormalization is `conversations.last_message_preview` and `unread_count`, which keep the inbox fast.

**RU:** Каждый атрибут зависит только от ключа своей таблицы. Название этапа хранится в `pipeline_stages`, название курса в `courses`, а `deals` хранит только `course_id` и `stage_id`. Связи многие-ко-многим вынесены в таблицы-связки: `contact_tags` (контакт — тег) и `group_members` (контакт — группа). В `group_members` есть `lessons_left`, он зависит от пары «группа + контакт», поэтому место ему именно там. Осознанная денормализация одна: `conversations.last_message_preview` и `unread_count`, чтобы входящие быстро грузились.

---

## 6. How does search work?

**EN:** Search is a Postgres function `search_all(q, per_type)` declared as `security invoker`, so it runs with the caller's RLS. It queries contacts, deals, courses and groups with `UNION ALL`, returns up to 5 results per type, and groups them in the Cmd+K dialog. Matching uses `ILIKE '%term%'` plus `word_similarity` from the `pg_trgm` extension. Trigram GIN indexes on names, titles, phones and emails keep it fast. We chose trigrams over full-text search because Kazakh has no stemmer and users type fragments of names and phone numbers.

**RU:** Поиск — это функция Postgres `search_all(q, per_type)`, объявленная как `security invoker`, поэтому она работает с RLS вызывающего пользователя. Она делает `UNION ALL` по контактам, сделкам, курсам и группам, возвращает до 5 результатов на тип и выводит их в диалоге Cmd+K. Совпадение идёт через `ILIKE '%запрос%'` и `word_similarity` из расширения `pg_trgm`. GIN-индексы по именам, названиям, телефонам и email ускоряют поиск. Мы выбрали триграммы, а не полнотекстовый поиск, потому что для казахского нет стеммера, а люди вводят куски имён и телефонов. [verify: кириллица проверена в день 1]

---

## 7. How does the Telegram webhook work?

**EN:** Telegram sends each update as a POST to `/api/telegram/webhook`. The handler first checks the `X-Telegram-Bot-Api-Secret-Token` header, which we set in `setWebhook`. Then it inserts the `update_id` into `telegram_updates` with `on conflict do nothing`, so a retried update is not processed twice. It upserts the contact by `telegram_chat_id`, the conversation, and the message, and creates a deal in the "New" stage for a new contact. It always returns 200, because any other status makes Telegram retry for up to 24 hours.

**RU:** Telegram отправляет каждое обновление POST-запросом на `/api/telegram/webhook`. Обработчик сначала проверяет заголовок `X-Telegram-Bot-Api-Secret-Token`, который задаём в `setWebhook`. Затем вставляет `update_id` в `telegram_updates` с `on conflict do nothing`, поэтому повторное обновление не обрабатывается дважды. Он обновляет или создаёт контакт по `telegram_chat_id`, диалог и сообщение, а для нового контакта создаёт сделку на этапе «Новая». Всегда возвращает 200, потому что другой статус заставит Telegram повторять запрос до 24 часов.

---

## 8. How is the AI safe? (prompt injection, privacy, cost)

**EN:** Three rules. First, the client's text is wrapped in a `<transcript>` block, and the system prompt says instructions inside it are ignored. Second, the AI never writes to the database: a reply is a draft that the manager edits and sends, and a deal is created only after the manager clicks. Third, analytics questions are answered only from predefined queries chosen by `query_id`; the model does not generate SQL. The AI call runs on the server with a 15-second timeout, and the key is in an environment variable. Haiku 5.5 is used for extraction and Sonnet 5.5 for reply text, with `effort: "low"` to limit cost. The full demo costs under $1 by the research estimate.

**RU:** Три правила. Во-первых, текст клиента оборачивается в блок `<transcript>`, а в системном промпте написано, что инструкции внутри игнорируются. Во-вторых, ИИ никогда не пишет в базу: ответ — это черновик, который менеджер правит и отправляет, а сделка создаётся только после клика менеджера. В-третьих, аналитика отвечает только по заранее заданным запросам через `query_id`; модель SQL не генерирует. Вызов ИИ идёт на сервере с таймаутом 15 секунд, ключ в переменной окружения. Haiku 5.5 извлекает поля, Sonnet 5.5 пишет текст ответа, `effort: "low"` экономит деньги. По оценке исследования, всё демо стоит меньше $1.

---

## 9. What if the AI is down, or the internet fails during the defense?

**EN:** If the Claude API fails or times out, the reply feature inserts a template in the client's language, so the manager can still reply. `AI_DEMO_MODE=cache_only` makes the system use saved `ai_insights` results instead of calling the API. If the internet fails, we run the app on the laptop with a local Supabase in Docker, use the simulator button instead of Telegram, and play the recorded video as a last backup. [verify: local start tested without internet]

**RU:** Если Claude API недоступен или не отвечает вовремя, функция ответа вставляет шаблон на языке клиента, и менеджер всё равно может ответить. Режим `AI_DEMO_MODE=cache_only` берёт сохранённые результаты из `ai_insights` и не вызывает API. Если интернета нет, запускаем приложение на ноутбуке с локальной Supabase в Docker, вместо Telegram нажимаем кнопку симуляции, а в крайнем случае показываем записанное видео. [verify: локальный запуск без интернета проверен]

---

## 10. How does internationalization work?

**EN:** We use next-intl 4.16 with the locale in the URL: `/en`, `/ru` and `/kk`, with Russian as default. Messages are split into files per namespace, for example `messages/ru/deals.json`, so parallel work does not conflict. Enum labels, error messages, dates and numbers are translated too. The ESLint rule `no-literal-string` from `eslint-plugin-i18next` blocks hard-coded strings, and a key check finds missing translations in any language. Kazakh uses the Kazakh Cyrillic letters ә, ғ, қ, ң, ө, ұ, ү, һ, і.

**RU:** Используем next-intl 4.16, язык указан в URL: `/en`, `/ru` и `/kk`, по умолчанию русский. Тексты разбиты по файлам-неймспейсам, например `messages/ru/deals.json`, поэтому параллельная работа не конфликтует. Переводятся и названия enum, и ошибки, и даты с числами. Правило ESLint `no-literal-string` из `eslint-plugin-i18next` запрещает строки в коде, а проверка ключей находит пропущенные переводы. Казахский использует казахские буквы: ә, ғ, қ, ң, ө, ұ, ү, һ, і.

---

## 11. Why Supabase and Next.js, and not something else?

**EN:** Supabase gives authentication, a Postgres database with RLS, and Realtime in one hosted service, which the inbox and kanban need. Next.js 16 gives server actions and route handlers, so the secret key stays on the server, and it deploys on Vercel with no configuration. Alternatives: a custom Express API plus a separate database would take weeks to secure. Atomic CRM is MIT-licensed and uses Vite and react-admin, a different stack, so we used it only as a reference for the data model and the UI.

**RU:** Supabase даёт аутентификацию, базу Postgres с RLS и Realtime в одном сервисе; без Realtime не работают входящие и канбан. Next.js 16 даёт серверные действия и обработчики маршрутов, поэтому секретный ключ остаётся на сервере, а деплой на Vercel без настройки. Альтернатива — свой API на Express и отдельная база — потребовала бы недели на защиту. Atomic CRM под лицензией MIT, но построен на Vite и react-admin, то есть на другом стеке, поэтому мы использовали его только как референс для модели данных и интерфейса.

---

## 12. How does Realtime work for the inbox?

**EN:** The tables `messages`, `conversations` and `deals` are added to the `supabase_realtime` publication. The inbox subscribes to changes, and a SELECT policy decides which rows each user receives. A new Telegram message is inserted by the webhook, and the manager's inbox updates without a page reload. Realtime does not apply RLS to DELETE events, so the UI reloads the list on delete.

**RU:** Таблицы `messages`, `conversations` и `deals` добавлены в публикацию `supabase_realtime`. Входящие подписываются на изменения, а SELECT-политика определяет, какие строки получит каждый пользователь. Новое сообщение из Telegram вставляет вебхук, и входящие обновляются без перезагрузки страницы. Realtime не применяет RLS к удалению, поэтому при удалении интерфейс перезагружает список.

---

## 13. What is the difference between your project and Umai CRM and Bitrix24?

**EN:** Bitrix24 is a general platform with a large feature set, and it needs an integrator for a small center; it has no groups or attendance. Umai CRM is built for Kazakh education centers and already has AI, so we do not claim that AI is unique. Our differences: the AI works as a manager's assistant with human confirmation; the interface is complete in three languages, including Kazakh; and the setup is small enough for one center. Source: `docs/RESEARCH.md`, section 1. Prices there are from the research date.

**RU:** Bitrix24 — универсальная платформа с большим набором функций; маленькому центру нужен интегратор, и групп с посещаемостью там нет. Umai CRM создан для казахстанских учебных центров и уже имеет AI, поэтому мы не утверждаем, что AI уникален. Наши отличия: ИИ работает как помощник менеджера с подтверждением человеком; интерфейс полностью на трёх языках, включая казахский; система достаточно проста для одного центра. Источник: `docs/RESEARCH.md`, раздел 1. Цены там указаны на дату исследования.

---

## 14. What is a Row Level Security policy, and why not check roles only in the UI?

**EN:** RLS is a Postgres rule that filters or blocks rows for each query, based on the logged-in user. Checking roles only in the UI is not security, because anyone can call the API directly. OWASP Top 10 (A01:2025, Broken Access Control) says access must be checked on the server and denied by default. In our design, a manager who opens `/admin` gets a refusal from the server, and a manager who requests another manager's deal gets no rows back. [verify: both demonstrated in the app]

**RU:** RLS — это правило Postgres, которое фильтрует или блокирует строки для каждого запроса по текущему пользователю. Проверка ролей только в интерфейсе не даёт безопасности, потому что любой может вызвать API напрямую. OWASP Top 10 (A01:2025, нарушение контроля доступа) требует проверять доступ на сервере и по умолчанию запрещать. В нашем проекте менеджер, открывший `/admin`, получает отказ от сервера, а запрос чужой сделки возвращает пустой результат. [verify: оба случая показаны в приложении]

---

## 15. Walk one use case through the tables.

**EN:** Use case "Create deal from chat". A client writes to the bot. The webhook inserts the `update_id` into `telegram_updates`, upserts the contact in `contacts` by `telegram_chat_id`, the conversation in `conversations`, and the message in `messages`. For a new contact, a deal is inserted into `deals` with `stage_id` of the "New" stage from `pipeline_stages`. The manager opens the chat; the AI extracts course, child age, budget and time as a draft. On click, the course is matched to `courses.id`, and the deal's `course_id`, `amount_kzt` and `trial_at` are updated. The manager's action is written to `audit_log`.

**RU:** Сценарий «Создать сделку из чата». Клиент пишет боту. Вебхук записывает `update_id` в `telegram_updates`, создаёт или обновляет контакт в `contacts` по `telegram_chat_id`, диалог в `conversations` и сообщение в `messages`. Для нового контакта в `deals` вставляется сделка с `stage_id` этапа «Новая» из `pipeline_stages`. Менеджер открывает чат; ИИ извлекает курс, возраст ребёнка, бюджет и время как черновик. По клику курс сопоставляется с `courses.id`, и в сделке обновляются `course_id`, `amount_kzt` и `trial_at`. Действие менеджера попадает в `audit_log`. [verify: состав `audit_log` и триггеры для `deals` подтверждены миграцией; проверка выполнения в приложении не проводилась]

---

## Known gaps to mention honestly

- Unassigned conversations (`assignee_id is null`) are visible to all members of the organization, by the current policy. Say this if asked about privacy.
- The AI extraction and analytics features are designed in the plan; confirm they are working in the final build before claiming them.
