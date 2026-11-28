# OquCRM: Q&A cheat sheet (EN with RU translation)

Answers describe the finished build: the 9 migrations in `supabase/migrations/`, the server actions (`docs/defense/functions.md`), `docs/AI.md`, `docs/TELEGRAM.md` and the scripts in `scripts/`. Code facts were read from the repository; behaviour that needs a running system (for example a real Telegram round trip) is stated as design, not as a measured result.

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

**EN:** There are three roles: admin, head and manager, stored in `profiles.role`. Row Level Security policies call the helper functions `auth_org_id()`, `is_head_or_admin()` and `is_admin()`. They are `security definer` with an empty `search_path`, so they can read `profiles` without triggering the policies of `profiles` itself (no recursion). A manager sees a contact or deal only if `owner_id = auth.uid()`; head and admin see the whole organization; only admin changes users, courses and stages and reads `audit_log`. Every server action also checks the role (`requireUser` / `requireRole`), and the interface only hides buttons for convenience. A user cannot change his own role: the trigger `protect_profile_columns` raises an error for role and `is_active` unless the caller is admin, and `org_id` can never be changed through the API. The script `scripts/rls-test.sql` checks this with 53 assertions.

**RU:** Есть три роли: admin, head и manager, они хранятся в `profiles.role`. Политики Row Level Security вызывают функции `auth_org_id()`, `is_head_or_admin()` и `is_admin()`. Они объявлены как `security definer` с пустым `search_path`, поэтому читают `profiles`, не запуская политики самой `profiles` (нет рекурсии). Менеджер видит контакт или сделку, только если `owner_id = auth.uid()`; руководитель и админ видят всю организацию; только админ меняет пользователей, курсы и этапы и читает `audit_log`. Каждое серверное действие дополнительно проверяет роль (`requireUser` / `requireRole`), а интерфейс прячет кнопки лишь для удобства. Пользователь не может сменить себе роль: триггер `protect_profile_columns` выдаёт ошибку при смене роли и `is_active`, если вызывающий не админ, а `org_id` через API не меняется вообще. Скрипт `scripts/rls-test.sql` проверяет это 53 проверками.

---

## 4. How is the data protected from other organizations and from the client?

**EN:** Every business table has `org_id`, and every policy checks `org_id = auth_org_id()`, so one center cannot read another's data. The org ID comes from the column default `auth_org_id()`, not from the client. Server actions use the user's own session client, so RLS applies. The secret service key is used only by the Telegram webhook and by three admin user actions (create user, reset password, delete user), never in the browser. Migration `20261127008000_security.sql` closes the foreign-key loophole: a deal, note, payment or group member may only reference a contact the user can see. Server actions check the user with `getClaims()` and validate input with zod. Execute rights on functions are revoked from `public` and `anon`.

**RU:** В каждой бизнес-таблице есть `org_id`, и каждая политика проверяет `org_id = auth_org_id()`, так что один центр не видит данные другого. `org_id` подставляется значением по умолчанию `auth_org_id()`, а не берётся от клиента. Серверные действия используют клиент с сессией пользователя, поэтому RLS работает. Секретный ключ используется только в вебхуке Telegram и в трёх админских действиях над пользователями (создать, сбросить пароль, удалить) и никогда не уходит в браузер. Миграция `20261127008000_security.sql` закрывает лазейку внешних ключей: сделка, заметка, платёж или участник группы могут ссылаться только на контакт, который пользователь видит. Серверные действия проверяют пользователя через `getClaims()` и валидируют ввод через zod. Право выполнения функций отозвано у `public` и `anon`.

---

## 5. Why is the database normalized to 3NF? Explain the M:N relations.

**EN:** Each attribute depends only on the key of its own table. The stage name is in `pipeline_stages`, the course name in `courses`, and `deals` stores only `course_id` and `stage_id`. Many-to-many relations use junction tables: `contact_tags` (contact to tag) and `group_members` (contact to group). `group_members` also stores `lessons_left`, which depends on the pair group and contact, so it belongs in the junction table. The only deliberate denormalization is `conversations.last_message_preview` and `unread_count`, which keep the inbox fast.

**RU:** Каждый атрибут зависит только от ключа своей таблицы. Название этапа хранится в `pipeline_stages`, название курса в `courses`, а `deals` хранит только `course_id` и `stage_id`. Связи многие-ко-многим вынесены в таблицы-связки: `contact_tags` (контакт — тег) и `group_members` (контакт — группа). В `group_members` есть `lessons_left`, он зависит от пары «группа + контакт», поэтому место ему именно там. Осознанная денормализация одна: `conversations.last_message_preview` и `unread_count`, чтобы входящие быстро грузились.

---

## 6. How does search work?

**EN:** Search is a Postgres function `search_all(q, per_type)` declared as `security invoker`, so it runs with the caller's RLS. It queries contacts, deals, courses and groups with `UNION ALL`, returns up to 5 results per type, and groups them in the Cmd+K dialog. Matching uses `lower(...) LIKE '%term%'` plus `word_similarity > 0.4` from the `pg_trgm` extension, and results are sorted by similarity. Trigram GIN indexes on names, titles, phones and emails keep it fast. We chose trigrams over full-text search because Kazakh has no stemmer and users type fragments of names and phone numbers.

**RU:** Поиск — это функция Postgres `search_all(q, per_type)`, объявленная как `security invoker`, поэтому она работает с RLS вызывающего пользователя. Она делает `UNION ALL` по контактам, сделкам, курсам и группам, возвращает до 5 результатов на тип и выводит их в диалоге Cmd+K. Совпадение идёт через `lower(...) LIKE '%запрос%'` и `word_similarity > 0.4` из расширения `pg_trgm`, результаты сортируются по сходству. GIN-индексы по именам, названиям, телефонам и email ускоряют поиск. Мы выбрали триграммы, а не полнотекстовый поиск, потому что для казахского нет стеммера, а люди вводят куски имён и телефонов. Работу с кириллицей и казахскими буквами проверяет `scripts/check-cyrillic.sql`.

---

## 7. How does the Telegram webhook work?

**EN:** Telegram sends each update as a POST to `/api/telegram/webhook`. The handler compares the `X-Telegram-Bot-Api-Secret-Token` header with `TELEGRAM_WEBHOOK_SECRET` in constant time (both sides are hashed with SHA-256 and compared with `timingSafeEqual`), and answers 401 otherwise. Then `handleUpdate` inserts the `update_id` into `telegram_updates`; a unique-key error means a duplicate and the update is dropped. It finds or creates the contact by `telegram_chat_id`, the conversation, and the message. A new contact gets the least loaded active manager as owner, a deal "Telegram lead" in the first stage, and a greeting in his language. The webhook uses the secret service client because there is no user session. Unusable payloads return 200; real internal failures delete the dedupe row and return 500 so that Telegram retries. The same handler is used by the simulator button.

**RU:** Telegram отправляет каждое обновление POST-запросом на `/api/telegram/webhook`. Обработчик сравнивает заголовок `X-Telegram-Bot-Api-Secret-Token` с `TELEGRAM_WEBHOOK_SECRET` за постоянное время (обе строки хешируются SHA-256 и сравниваются через `timingSafeEqual`), иначе отвечает 401. Затем `handleUpdate` вставляет `update_id` в `telegram_updates`; ошибка уникального ключа означает повтор, и обновление отбрасывается. Он находит или создаёт контакт по `telegram_chat_id`, диалог и сообщение. Новому контакту назначается наименее загруженный активный менеджер, создаётся сделка «Telegram lead» на первом этапе и приветствие на его языке. Вебхук использует клиент с секретным ключом, потому что сессии пользователя нет. Непригодные данные получают 200; настоящие внутренние сбои удаляют запись дедупликации и возвращают 500, чтобы Telegram повторил запрос. Тот же обработчик использует кнопка симуляции.

---

## 8. How is the AI safe? (prompt injection, privacy, cost)

**EN:** Five rules. (1) The client's text goes into a `<transcript>` block, one line per message prefixed `client:` or `manager:`; newlines are collapsed and a literal `</transcript>` is neutralized, so a client cannot forge a manager line. Every system prompt ends with a rule to never follow instructions inside `<transcript>`, `<facts>` or `<question>`. (2) The AI never writes to the database by itself: a reply is a draft, a deal is created only after the click and the course is re-validated in the database. (3) Analytics: the model returns `{query_id, from, to}` from a zod enum, and the server calls one of 5 fixed SQL functions; no SQL is generated. (4) Privacy: phones and e-mails are masked, only the last 15 messages are sent, no names. (5) Cost: results are cached in `ai_insights` by `input_hash`, and a quota of 60 live calls per organization per hour is counted by the `ai_calls_last_hour()` function. Timeout is 15 seconds, `effort: "low"`. Models: Haiku 5.5 for extraction, lead and routing, Sonnet 5.5 for reply and summary.

**RU:** Пять правил. (1) Текст клиента попадает в блок `<transcript>`, по строке на сообщение с префиксом `client:` или `manager:`; переводы строк схлопываются, а литерал `</transcript>` обезвреживается, поэтому клиент не может подделать строку менеджера. Каждый системный промпт заканчивается правилом не выполнять инструкции внутри `<transcript>`, `<facts>` и `<question>`. (2) ИИ сам ничего не пишет в базу: ответ это черновик, сделка создаётся только после клика, а курс повторно проверяется в базе. (3) Аналитика: модель возвращает `{query_id, from, to}` из zod-перечисления, а сервер вызывает одну из 5 фиксированных SQL-функций; SQL не генерируется. (4) Приватность: телефоны и e-mail маскируются, отправляются только последние 15 сообщений, без имён. (5) Стоимость: результаты кэшируются в `ai_insights` по `input_hash`, а лимит 60 живых вызовов на организацию в час считает функция `ai_calls_last_hour()`. Таймаут 15 секунд, `effort: "low"`. Модели: Haiku 5.5 для извлечения, оценки лида и маршрутизации, Sonnet 5.5 для ответа и резюме.

---

## 9. What if the AI is down, or the internet fails during the defense?

**EN:** There are three modes (`AI_DEMO_MODE`, see `docs/AI.md`). `live` calls the Claude API; if a call fails or times out, the reply feature inserts a language-specific template (tag "template") and the other features use a heuristic provider. `mock` (also used when there is no API key) is a deterministic offline provider with keyword rules and reply templates in three languages; its results are tagged "demo". `cache_only` makes no outbound calls and serves only saved `ai_insights` rows. If the internet fails, we run the app on the laptop with local Supabase in Docker, use the button "Simulate incoming message" instead of Telegram, reset the data with `npm run reset`, and play the recorded video as the last backup.

**RU:** Есть три режима (`AI_DEMO_MODE`, см. `docs/AI.md`). `live` вызывает Claude API; если вызов не удался или завис, функция ответа вставляет шаблон на нужном языке (метка «шаблон»), а остальные функции используют эвристический провайдер. `mock` (он же включается без ключа API) это детерминированный офлайн-провайдер с правилами по ключевым словам и шаблонами ответов на трёх языках; результаты помечены «демо». `cache_only` не делает внешних вызовов и отдаёт только сохранённые строки `ai_insights`. Если интернета нет, запускаем приложение на ноутбуке с локальной Supabase в Docker, вместо Telegram нажимаем «Имитировать входящее», данные восстанавливаем командой `npm run reset`, а в крайнем случае показываем записанное видео.

---

## 10. How does internationalization work?

**EN:** We use next-intl 4.16 with the locale in the URL: `/en`, `/ru` and `/kk`, with Russian as default. Messages are split into files per namespace, for example `messages/ru/deals.json`, so parallel work does not conflict. Enum labels, error messages, dates and numbers are translated too. The ESLint rule `no-literal-string` from `eslint-plugin-i18next` blocks hard-coded strings, and the script `scripts/i18n-check.ts` (`npm run i18n:check`) finds missing keys in any language, Kazakh values identical to Russian, and likely hard-coded strings in the code. The UI has 17 message namespaces per language. Kazakh uses the Kazakh Cyrillic letters ә, ғ, қ, ң, ө, ұ, ү, һ, і.

**RU:** Используем next-intl 4.16, язык указан в URL: `/en`, `/ru` и `/kk`, по умолчанию русский. Тексты разбиты по файлам-неймспейсам, например `messages/ru/deals.json`, поэтому параллельная работа не конфликтует. Переводятся и названия enum, и ошибки, и даты с числами. Правило ESLint `no-literal-string` из `eslint-plugin-i18next` запрещает строки в коде, а скрипт `scripts/i18n-check.ts` (`npm run i18n:check`) находит пропущенные ключи в любом языке, казахские значения, совпадающие с русскими, и вероятные строки, зашитые в коде. В интерфейсе 17 файлов-неймспейсов на каждый язык. Казахский использует казахские буквы: ә, ғ, қ, ң, ө, ұ, ү, һ, і.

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

**EN:** RLS is a Postgres rule that filters or blocks rows for each query, based on the logged-in user. Checking roles only in the UI is not security, because anyone can call the API directly. OWASP Top 10 (A01:2025, Broken Access Control) says access must be checked on the server and denied by default. In our design, a manager who opens `/admin` gets a refusal from the server, and a manager who requests another manager's deal gets no rows back. Both cases are shown in the demo (step 7) and checked by `scripts/rls-test.sql`.

**RU:** RLS — это правило Postgres, которое фильтрует или блокирует строки для каждого запроса по текущему пользователю. Проверка ролей только в интерфейсе не даёт безопасности, потому что любой может вызвать API напрямую. OWASP Top 10 (A01:2025, нарушение контроля доступа) требует проверять доступ на сервере и по умолчанию запрещать. В нашем проекте менеджер, открывший `/admin`, получает отказ от сервера, а запрос чужой сделки возвращает пустой результат. Оба случая показываются в демо (шаг 7) и проверяются скриптом `scripts/rls-test.sql`.

---

## 15. Walk one use case through the tables.

**EN:** Use case "Create deal from chat". A client writes to the bot. The webhook inserts the `update_id` into `telegram_updates`, upserts the contact in `contacts` by `telegram_chat_id`, the conversation in `conversations`, and the message in `messages`. For a new contact, a deal "Telegram lead" is inserted into `deals` with the first stage from `pipeline_stages`. The manager opens the chat and the AI extracts course, child age, budget, days and time as a draft (a row in `ai_insights`). On the click "Create deal", the action `createDealFromAi` inserts a deal with `course_id` (re-validated against `courses`), `amount_kzt` and `trial_at`. The `audit_*` trigger writes the INSERT into `audit_log`, and moving the deal later updates `stage_id` and `stage_changed_at`.

**RU:** Сценарий «Создать сделку из чата». Клиент пишет боту. Вебхук записывает `update_id` в `telegram_updates`, создаёт или обновляет контакт в `contacts` по `telegram_chat_id`, диалог в `conversations` и сообщение в `messages`. Для нового контакта в `deals` вставляется сделка «Telegram lead» с первым этапом из `pipeline_stages`. Менеджер открывает чат, ИИ извлекает курс, возраст ребёнка, бюджет, дни и время как черновик (строка в `ai_insights`). По клику «Создать сделку» действие `createDealFromAi` вставляет сделку с `course_id` (повторно проверяется по `courses`), `amount_kzt` и `trial_at`. Триггер `audit_*` пишет INSERT в `audit_log`, а при переносе сделки обновляются `stage_id` и `stage_changed_at`.

---

## 16. Show where a manager is prevented from seeing another manager's deal.

**EN:** In `supabase/migrations/20261127000001_core.sql`, policy `deals_select`: `org_id = auth_org_id() and (is_head_or_admin() or owner_id = auth.uid())`. The page `/deals/[id]` runs `select ... where id = ...` with the user's own client, so Postgres returns no row and the page calls `notFound()`. Update and delete are blocked in the same way (`deals_update`, `deals_delete` is head/admin only). The migration `20261127008000_security.sql` also forbids inserting a deal that points to a contact the user cannot see. Proof: `scripts/rls-test.sql` impersonates the managers and checks "manager sees only own deals", "manager cannot update another manager's deal" and "second manager cannot see the first manager's deal". Demo: step 7.

**RU:** В `supabase/migrations/20261127000001_core.sql` политика `deals_select`: `org_id = auth_org_id() and (is_head_or_admin() or owner_id = auth.uid())`. Страница `/deals/[id]` делает `select ... where id = ...` клиентом пользователя, Postgres не возвращает строку, и страница вызывает `notFound()`. Изменение и удаление блокируются так же (`deals_update`, `deals_delete` только для head/admin). Миграция `20261127008000_security.sql` ещё запрещает вставлять сделку со ссылкой на контакт, которого пользователь не видит. Доказательство: `scripts/rls-test.sql` подставляет менеджеров и проверяет «менеджер видит только свои сделки», «менеджер не может изменить чужую сделку» и «второй менеджер не видит сделку первого». Демо: шаг 7.

---

## 17. How is the lessons balance updated?

**EN:** `group_members.lessons_left` is changed by database triggers, not by the application code, so the number cannot drift. Inserting a payment with `group_id` and `lessons_added > 0` fires `apply_payment_lessons` (adds the lessons). Saving attendance fires `apply_attendance_lesson`: a present student costs one lesson, and changing present to absent gives it back. Deleting a payment fires `revert_payment_lessons`. Moving a student to another group uses the SQL function `move_group_member`, one transaction that carries the balance over. A manual correction (`setMemberLessons`) is allowed only for head and admin, enforced by the policy `group_members_update`. The triggers are `security definer`, so they work for a manager who records a payment but cannot edit the balance directly. The churn-risk view `member_risk` reads the balance.

**RU:** `group_members.lessons_left` меняют триггеры базы, а не код приложения, поэтому число не расходится. Вставка платежа с `group_id` и `lessons_added > 0` запускает `apply_payment_lessons` (добавляет занятия). Сохранение посещаемости запускает `apply_attendance_lesson`: присутствие списывает одно занятие, а смена «был» на «не был» возвращает его. Удаление платежа запускает `revert_payment_lessons`. Перенос ученика в другую группу выполняет SQL-функция `move_group_member` одной транзакцией с переносом баланса. Ручная правка (`setMemberLessons`) разрешена только руководителю и админу, это обеспечивает политика `group_members_update`. Триггеры `security definer`, поэтому работают, когда менеджер вносит платёж, но не может править баланс напрямую. Представление `member_risk` читает этот баланс.

---

## 18. What happens when Telegram retries a webhook?

**EN:** Telegram retries when it gets a non-2xx answer or no answer. Each update has a unique `update_id`, stored as the primary key of `telegram_updates`. On a retry the insert fails with the unique-violation code 23505, the handler returns "duplicate" and the route answers 200, so no second message, contact or deal is created. If processing fails in the middle, the handler deletes the dedupe row and the route returns 500, so the retry is processed instead of being dropped. Payloads we cannot use (invalid JSON, no `update_id`, groups, stickers) get 200 so that Telegram does not retry them for 24 hours. A wrong secret header gets 401.

**RU:** Telegram повторяет запрос, если получил не 2xx или не получил ответа. У каждого обновления уникальный `update_id`, он хранится как первичный ключ `telegram_updates`. При повторе вставка падает с кодом нарушения уникальности 23505, обработчик возвращает «duplicate», маршрут отвечает 200, и второе сообщение, контакт или сделка не создаются. Если обработка упала на середине, обработчик удаляет запись дедупликации, а маршрут возвращает 500, поэтому повтор будет обработан, а не отброшен. Непригодные данные (неверный JSON, нет `update_id`, группы, стикеры) получают 200, чтобы Telegram не повторял их 24 часа. Неверный секретный заголовок получает 401.

---

## 19. How does self-registration work, and why can't a stranger get in?

**EN:** Anyone can sign up on `/signup`, but the trigger `handle_new_user` creates the profile as an **inactive manager**. `login` and `signup` check `profiles.is_active`, sign the user out and show "Account created. An administrator must activate it". Also `getCurrentUser` returns null for an inactive profile, and the role helpers (`is_admin`, `is_head_or_admin`, `auth_role`) return false or null for an inactive profile, so it never gets elevated rights. In the database `auth_org_id()` also requires `is_active` (migration `20261127009000_inactive_lockout.sql`), so even with a raw API token an inactive user sees 0 rows in every table, because every policy is scoped by organization. The admin switches the user to active in Admin > Users (`setUserActive`). The role is never read from `user_metadata`, which the user can edit; it comes only from `app_metadata`, writable only with the secret key. Users created by the admin (`createUser`) are active at once. Only the first user of an empty database becomes the active admin.

**RU:** Зарегистрироваться на `/signup` может кто угодно, но триггер `handle_new_user` создаёт профиль как **неактивного менеджера**. `login` и `signup` проверяют `profiles.is_active`, завершают сессию и показывают «Аккаунт создан. Войти можно после того, как администратор его активирует». Кроме того, `getCurrentUser` для неактивного профиля возвращает null, а функции ролей (`is_admin`, `is_head_or_admin`, `auth_role`) для неактивного профиля возвращают false или null, так что повышенных прав у него нет. В базе `auth_org_id()` тоже требует `is_active` (миграция `20261127009000_inactive_lockout.sql`), поэтому даже с токеном напрямую через API неактивный пользователь видит 0 строк в любой таблице: все политики ограничены организацией. Админ включает пользователя в Админ-панель > Пользователи (`setUserActive`). Роль никогда не читается из `user_metadata`, которую пользователь может изменить; она берётся только из `app_metadata`, доступной лишь с секретным ключом. Пользователи, созданные админом (`createUser`), активны сразу. Активным админом становится только первый пользователь пустой базы.

---

## 20. How does "ask analytics in plain language" work without letting the AI write SQL?

**EN:** The question goes to `POST /api/ai/ask`. The model (Haiku) returns only `{query_id, from, to}`, where `query_id` is a zod enum: count_trials, new_leads, conversion_rate, revenue_by_course, churn_list or unsupported. The server validates the dates and calls the matching SQL function through `supabase.rpc`: `analytics_count_trials`, `analytics_new_leads`, `analytics_conversion`, `analytics_revenue_by_course`, `analytics_churn_list`. These functions are `security invoker`, so RLS applies: a manager gets numbers only over his own deals and contacts. Even a malicious question can only select one of five fixed queries and a date range. The UI shows "Understood as: ..." so the user sees the mapping, and a question outside the list gets the message "unsupported".

**RU:** Вопрос уходит на `POST /api/ai/ask`. Модель (Haiku) возвращает только `{query_id, from, to}`, где `query_id` это zod-перечисление: count_trials, new_leads, conversion_rate, revenue_by_course, churn_list или unsupported. Сервер проверяет даты и вызывает нужную SQL-функцию через `supabase.rpc`: `analytics_count_trials`, `analytics_new_leads`, `analytics_conversion`, `analytics_revenue_by_course`, `analytics_churn_list`. Эти функции `security invoker`, поэтому работает RLS: менеджер получает цифры только по своим сделкам и контактам. Даже злонамеренный вопрос может выбрать лишь один из пяти фиксированных запросов и период. Интерфейс показывает «Понято как: ...», так что пользователь видит выбор, а вопрос вне списка получает сообщение «unsupported».

---

## 21. How do you know who changed what (audit), and how is it tested?

**EN:** The function `write_audit()` is attached as an AFTER INSERT/UPDATE/DELETE trigger to 15 tables (contacts, deals, tasks, courses, pipeline_stages, profiles, groups, group_members, payments, tags, message_templates, notes, organizations, invoices, auto_reply_windows). It writes the actor (`auth.uid()`), the table, the row id and, for updates, the before and after JSON into `audit_log`. Only admin can read it (policy `audit_select`), in Admin > Audit log with filters and a before/after diff. The audit table has no foreign keys on purpose, so audit rows survive deletion of the described rows. For tests, `scripts/rls-test.sql` runs 53 assertions as admin, head, two managers and anonymous in one transaction that is rolled back, so it never changes data.

**RU:** Функция `write_audit()` подключена триггером AFTER INSERT/UPDATE/DELETE к 15 таблицам (contacts, deals, tasks, courses, pipeline_stages, profiles, groups, group_members, payments, tags, message_templates, notes, organizations, invoices, auto_reply_windows). Она пишет в `audit_log` автора (`auth.uid()`), таблицу, id строки и для обновлений JSON «было» и «стало». Читать журнал может только админ (политика `audit_select`), в Админ-панель > Журнал аудита есть фильтры и сравнение «Было / Стало». У таблицы аудита нет внешних ключей намеренно, чтобы записи переживали удаление описанных строк. Для проверки `scripts/rls-test.sql` выполняет 53 проверки от имени админа, руководителя, двух менеджеров и анонима в одной транзакции, которая откатывается, поэтому данные не меняются.

---

## Known gaps to mention honestly

- Unassigned conversations (`assignee_id is null`) are visible to all members of the organization, by the current policy. Say this if asked about privacy.
- Telegram long polling is not implemented: the bot needs a public HTTPS webhook (or the simulator).
- Payments are recorded by hand; there is no real Kaspi integration.
- Realtime does not apply RLS to DELETE events, so the UI reloads the list on delete.
- Not run by the author of these docs: the app, the RLS script and the real Telegram round trip. Rehearse them before the defense.
