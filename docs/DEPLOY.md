# Деплой OquCRM: Supabase Cloud + GitHub + Vercel + Telegram + AI

Пошаговая инструкция для защиты. Нужны аккаунты Supabase, Vercel и GitHub. Все команды — для PowerShell в папке проекта `C:\Users\RBk\Desktop\BekeJan\IT_PROJECTS\crm-final`.

**Важно про секреты.** Ключи (secret key, bot token, API key) не коммитим в GitHub и не вставляем в этот файл и в чаты. Они живут только в `.env.local` (локально) и в Environment Variables Vercel (в деплое). `.env*` уже есть в `.gitignore` (проверено), и `.env.local` не попадал в коммиты.

## Текущее состояние (2 декабря 2026)

Шаги 1–7 уже выполнены. Инструкция нужна, чтобы повторить развёртывание с нуля или понять, как оно устроено.

| Что | Где |
|---|---|
| Сайт | https://oqu-crm-gold.vercel.app (Vercel, регион fra1) |
| База | Supabase Cloud, проект `oqucrm`, регион Frankfurt (eu-central-1) |
| Код | приватный репозиторий GitHub `BKJN1/oqucrm`, ветка `main` |
| Облачные ключи | `.env.cloud.local` в папке проекта (не в git) |

**Как выкладывать изменения.** Vercel не подключён к GitHub, поэтому push в GitHub сайт не обновляет. Порядок:

```powershell
cd C:\Users\RBk\Desktop\BekeJan\IT_PROJECTS\crm-final
npx supabase db push --remote -p <пароль базы>   # только если есть новые миграции; пароль: SUPABASE_DB_PASSWORD в .env.local
npx vercel@latest deploy --prod --yes
git push origin main            # сохранить код в GitHub
```

Сначала миграции, потом код: новый код может обращаться к новым таблицам и колонкам.

**После выкладки счетов и автоответа** админ настраивает на живом сайте:
- Админ-панель → Организация → «Реквизиты для оплаты» (иначе в счёте клиенту не будет реквизитов);
- Админ-панель → AI-автоответ → режим (по умолчанию «Выключен»).

---

Схема: браузер → Vercel (Next.js, регион fra1) → Supabase Cloud (регион Frankfurt, eu-central-1). Telegram шлёт вебхук на `https://<проект>.vercel.app/api/telegram/webhook`.

---

## 1. Создать проект Supabase Cloud

1. Зайти на supabase.com → **New project**.
2. Organization: своя. Name: `oqu-crm`. Region: **Frankfurt (eu-central-1)** или ближайший к вам. Задать Database password и сохранить его в менеджере паролей (понадобится для `supabase link`).
3. Дождаться создания (1–2 минуты).
4. Взять данные (**Project Settings → API / API Keys**):
   - **Project URL** вида `https://<ref>.supabase.co` — это `NEXT_PUBLIC_SUPABASE_URL`;
   - **Publishable key** — это `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
   - **Secret key** — это `SUPABASE_SECRET_KEY`. Ключ только для сервера, никуда больше не вставлять.
   - `<ref>` — часть URL проекта (Project ID), понадобится в шаге 2.

Названия пунктов меню в Supabase иногда меняются: если не нашли, проверить по документации (проверить).

---

## 2. Залить схему в облако

Проект использует миграции из `supabase/migrations/` (15 файлов, от `20261127000001_core.sql` до `20261128000005_invoices.sql`). Команда `db push` применяет их по порядку.

Из папки проекта:

```powershell
cd C:\Users\RBk\Desktop\BekeJan\IT_PROJECTS\crm-final
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push
```

- `login` откроет браузер и попросит токен доступа — получаем его в браузере, не в чате.
- `link` спросит Database password, который задали в шаге 1.
- `db push` покажет список миграций и попросит подтверждение (`Y`).

Realtime-публикацию заполняют сами миграции: `messages`, `conversations` и `deals` (миграция core), `notifications` и `invoices` (более поздние миграции). Отдельно ничего включать не нужно. Проверить в Supabase: **Database → Publications → supabase_realtime** должна содержать эти 5 таблиц.

Проверка: **Table Editor** показывает таблицы `organizations`, `contacts`, `deals` и т. д. Если таблиц нет — `db push` не прошёл, смотреть вывод ошибки (проверить).

---

## 3. Залить демо-данные в облако

`npm run seed` = `tsx scripts/seed.ts`. Скрипт:
- сначала вызывает `process.loadEnvFile(".env.local")` (то есть читает локальный файл);
- берёт `NEXT_PUBLIC_SUPABASE_URL` и `SUPABASE_SECRET_KEY` из `process.env`;
- **удаляет** старую организацию `demo` и пользователей `*@oqu.kz`, затем создаёт заново.

Чтобы он работал с облаком, задаём переменные окружения в текущей сессии PowerShell. Переменные из командной строки имеют приоритет над `.env.local` (Node не перезаписывает уже заданные переменные — проверено 2026-11-27 на Node 24.13: `process.loadEnvFile` оставил значение из PowerShell).

```powershell
cd C:\Users\RBk\Desktop\BekeJan\IT_PROJECTS\crm-final
$env:NEXT_PUBLIC_SUPABASE_URL = "https://<ref>.supabase.co"
$env:SUPABASE_SECRET_KEY = "<ваш secret key>"
npm run seed
```

После успешного запуска сразу очистить и закрыть окно:

```powershell
Remove-Item Env:SUPABASE_SECRET_KEY
Remove-Item Env:NEXT_PUBLIC_SUPABASE_URL
```

Проверка: в Supabase **Table Editor → organizations** есть «Oqu Academy»; **Authentication → Users** содержит `admin@oqu.kz`, `head@oqu.kz`, `aliya@oqu.kz`, `dias@oqu.kz`. Пароль у всех `demo1234`.

Если seed упал: смотреть текст ошибки, чаще всего это неверный secret key или не применённые миграции (шаг 2). Не запускать seed дважды подряд без причины: он идемпотентен, но лишний раз трогает данные (проверить).

---

## 4. Настройки Auth в Supabase

**Authentication → URL Configuration:**
- **Site URL** = адрес Vercel, например `https://oqu-crm.vercel.app` (появится после шага 5; вернуться сюда и заменить). Пока деплоя нет, можно поставить `http://127.0.0.1:3000`, но для облака этого недостаточно.
- **Redirect URLs** добавить `https://<проект>.vercel.app/**`.

**Authentication → Sign In / Providers → Email → Confirm email:**

| Вариант | Плюсы | Минусы |
|---|---|---|
| Выключить подтверждение | демо-логины работают сразу, нет зависимости от почты | меньше безопасности, любой может зарегистрироваться по email |
| Оставить включённым | честная настройка, как в продакшене | письма могут уйти в спам или задерживаться; на защите это лишний риск |

Рекомендация для защиты: **выключить** подтверждение, если вход только по демо-аккаунтам. Учётные записи seed уже созданы и подтверждены (проверить, что у них стоит подтверждённый email).

---

## 5. GitHub и Vercel

### 5.1. Приватный репозиторий GitHub

Уже сделано: репозиторий `BKJN1/oqucrm`. Команды ниже нужны только для развёртывания с нуля в новый репозиторий:

```powershell
cd C:\Users\RBk\Desktop\BekeJan\IT_PROJECTS\crm-final
git init
git add .
git status
git commit -m "Initial commit: OquCRM"
gh repo create oqu-crm --private --source=. --remote=origin --push
```

Перед `git add .` проверить `git status`: в списке **не должно быть** `.env.local` и других файлов с ключами (проверить `.gitignore`). Если `.env.local` попал в индекс: `git rm --cached .env.local` и коммит заново.

Нужен залогиненный `gh` (`gh auth login`, проверить).

### 5.2. Импорт в Vercel

Сейчас сайт выложен командой `npx vercel@latest deploy --prod` без связи с GitHub. Импорт через GitHub ниже — альтернатива: тогда каждый push в `main` будет выкладывать сайт автоматически.

1. vercel.com → **Add New… → Project** → выбрать репозиторий (Import). Vercel должен подключиться к GitHub (разрешить доступ к приватному репозиторию).
2. Framework Preset: **Next.js** (определится сам). Root Directory: корень.
3. **Environment Variables** — добавить **все** переменные ниже до первого деплоя (или позже, но тогда будет редеплой):

| Имя | Что вписать | Где нужна |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL из шага 1 | браузер и сервер |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key из шага 1 | браузер и сервер |
| `SUPABASE_SECRET_KEY` | Secret key из шага 1 (помечать как Sensitive) | только сервер |
| `ANTHROPIC_API_KEY` | ключ Anthropic (шаг 7); пусто = mock | только сервер |
| `AI_DEMO_MODE` | `live` (шаг 7) | сервер |
| `AI_REPLY_MODEL` | значение из `.env.local` (модель для ответов, по `docs/AI.md` — `claude-sonnet-5-5`) | сервер |
| `AI_FAST_MODEL` | значение из `.env.local` (по `docs/AI.md` — `claude-haiku-5-5`) | сервер |
| `TELEGRAM_BOT_TOKEN` | токен от @BotFather (шаг 6) (помечать как Sensitive) | сервер |
| `TELEGRAM_WEBHOOK_SECRET` | случайная строка (шаг 6) | сервер |
| `DEFAULT_ORG_ID` | UUID организации (шаг 6) | сервер |
| `ALLOW_SIMULATE` | `1` — включает кнопку «Simulate incoming message» в продакшене (план Б) | сервер |

Переменных ровно 11. Имена сверены с `.env.local` (переменная `NEXT_PUBLIC_SUPABASE_*` видна в браузере — это нормально, это публичный ключ; secret key, bot token и API key — только для сервера, их не должно быть видно в клиенте). Значения из `.env.local` локальные: для облака `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` и `SUPABASE_SECRET_KEY` берём из облачного проекта, а не из локального файла.

4. **Region функций.** Vercel по умолчанию разворачивает функции в `iad1` (Вашингтон), это далеко от Supabase во Франкфурте (лишние ~100 мс на каждый запрос). Меняем на Frankfurt:
   - Project → **Settings → Functions → Function Region** → выбрать **Frankfurt, Germany (fra1)**. Сохранить (проверить, что опция доступна на Hobby-плане).
   - В `vercel.json` уже стоит `"regions": ["fra1"]`, поэтому регион задан и без этой настройки.
5. **Deploy.** Дождаться статуса Ready. Скопировать адрес `https://<проект>.vercel.app`.
6. Вернуться в Supabase (шаг 4) и вписать этот адрес в **Site URL** и **Redirect URLs**.
7. Открыть адрес, войти как `admin@oqu.kz` / `demo1234`. Если вход не работает — проверить Site URL и переменные (проверить).

После любого изменения переменных в Vercel: **Deployments → … → Redeploy**. Без этого новые значения не применятся.

---

## 6. Telegram

1. В Telegram открыть **@BotFather** → `/newbot` → задать имя и username (заканчивается на `bot`). Скопировать токен.
2. `TELEGRAM_BOT_TOKEN` = токен. Не публиковать его и не отправлять в чаты.
3. `TELEGRAM_WEBHOOK_SECRET` — случайная строка из символов `A-Z a-z 0-9 _ -`, до 256 символов. Например, в PowerShell:
   ```powershell
   [guid]::NewGuid().ToString("N")
   ```
   Строка из 32 hex-символов подходит. Записать в Vercel.
4. `DEFAULT_ORG_ID` — id организации, которой попадают лиды из Telegram. Если не задать, берётся самая старая организация (в демо это «Oqu Academy», но лучше задать явно).
   - Supabase → **Table Editor → organizations** → колонка `id` у строки «Oqu Academy». Скопировать UUID.
   - Или **SQL Editor**: `select id, name from organizations;` (это чтение, не меняет данные).
5. Сохранить переменные в Vercel → **Redeploy**.
6. Открыть `https://<проект>.vercel.app/admin/telegram` под `admin@oqu.kz`.
   - Видно имя бота и список переменных (настроены / нет).
   - Вставить **публичный https-адрес** `https://<проект>.vercel.app` и нажать **Register webhook**. Приложение вызывает `setWebhook` с `secret_token`, `allowed_updates: ["message"]`, `drop_pending_updates: true`.
7. Проверка: на той же странице смотреть `url`, `pending_update_count` и `last_error_message`. Для сырых данных можно открыть `getWebhookInfo` в браузере:
   `https://api.telegram.org/bot<TOKEN>/getWebhookInfo`
   Это содержит токен в адресе: делать только в своём браузере, не копировать ссылку никуда и не присылать в чаты. Надёжнее смотреть ту же информацию на странице `/admin/telegram` (проверить, что страница показывает поля `pending_update_count` и `last_error_message`).
8. Написать боту с телефона (сначала нажать **Start**, иначе бот не может писать первым). В **Inbox** диалог появляется без перезагрузки.

Если `last_error_message` = 401 — не совпадает `TELEGRAM_WEBHOOK_SECRET`. Если 500 — смотреть логи Vercel (**Deployments → Logs / Runtime Logs**, проверить путь).

Для разработки и демо на двух ботах: отдельный тестовый бот локально, чтобы локальный вебхук не перехватывал апдейты боевого.

---

## 7. AI (Anthropic)

Нужны ключ Anthropic (console.anthropic.com → API Keys) и баланс/лимиты на аккаунте (проверить текущие цены и лимиты в консоли, в `docs/RESEARCH.md` раздел 5 цены от 2026-11-03).

В Vercel:
- `ANTHROPIC_API_KEY` = ключ (Sensitive);
- `AI_DEMO_MODE` = `live`;
- `AI_REPLY_MODEL` и `AI_FAST_MODEL` — значения из `.env.local`;
- **Redeploy**.

Проверка: в Inbox открыть диалог, нажать **AI reply** — текст должен печататься постепенно. Статус «template» или «demo» означает, что ответ пришёл не от живой модели.

**Откат на случай сбоев или лимитов** (меняем переменную и делаем Redeploy):

| Режим | Что делает | Когда использовать |
|---|---|---|
| `AI_DEMO_MODE=mock` | детерминированная заглушка, без сети | интернет или ключ не работают; ключ можно не трогать |
| `AI_DEMO_MODE=cache_only` | отдаёт только уже сохранённые результаты из `ai_insights` без вызовов | Заранее прогоняем все функции в `live` или `mock`, потом переключаем на `cache_only` для записи и демо |
| `live` | настоящие вызовы | основной режим |

Лимит: 60 вызовов на организацию в час. Если лимит достигнут, интерфейс пишет об этом; в `mock` лимита нет.

---

## 8. Чек-лист перед защитой

**За день до защиты:**
- [ ] Открыть сайт на Vercel и войти: Supabase мог перевести проект на паузу после 7 дней без активности (free-план). Если на паузе — нажать **Restore** в дашборде Supabase и подождать (проверить время восстановления).
- [ ] Проверить `/admin/telegram`: webhook зарегистрирован, `last_error_message` пустой.
- [ ] Проверить AI reply в `live` и заранее прогреть ключевые сценарии.
- [ ] Прогнать демо целиком в том же браузере, в котором будете показывать.
- [ ] Записать резервное видео (см. ниже).

**Утром в день защиты:**
- [ ] Ещё раз открыть сайт и войти (прогрев, снятие паузы).
- [ ] Сделать «прогревочные» клики: открыть Inbox, Deals, Analytics, Contacts — чтобы функции Vercel и Supabase были тёплыми.
- [ ] Отправить тестовое сообщение боту **с мобильного интернета** (не Wi-Fi аудитории): диалог должен появиться в Inbox.
- [ ] Ответить из CRM в Telegram — галочки статуса.
- [ ] Проверить AI reply. Если не работает — переключить на `mock` заранее, а не во время показа.
- [ ] Закрыть лишние вкладки, включить режим «не беспокоить» на телефоне и компьютере.

**План Б: `npm run reset` локально.** Если облако недоступно, локальная база пересоздаётся командой:
```powershell
cd C:\Users\RBk\Desktop\BekeJan\IT_PROJECTS\crm-final
npm run reset
```
Требует запущенного Docker Desktop и локального стека Supabase (`npx supabase start`). Команда выполняет `supabase db reset` и затем `tsx scripts/seed.ts`, который читает `.env.local` с локальными ключами (проверить, что `.env.local` содержит локальные значения, а не облачные).

**Запуск полностью без интернета:**
```powershell
cd C:\Users\RBk\Desktop\BekeJan\IT_PROJECTS\crm-final
npx supabase start
```
В `.env.local` выставить `AI_DEMO_MODE=mock` (или оставить `ANTHROPIC_API_KEY` пустым). Затем:
```powershell
npm run dev
```
Открыть http://localhost:3000. Для Telegram используем кнопку **Simulate incoming message** в Inbox (роли admin или head): в dev-режиме она включена всегда. Образы Docker для `supabase start` уже скачаны на этом ноутбуке (проверено 2026-11-27), повторно интернет для запуска не нужен.

**Резервное видео.** Записать полный сценарий демо (вход, Inbox с Telegram или симулятором, AI reply, сделка, аналитика) встроенной записью экрана Windows (`Win + G`) или OBS (проверить, что запись захватывает браузер и звук). Файл хранить локально и на флешке, не только в облаке.
