# Telegram channel: setup and demo

## Environment variables (`.env.local` / Vercel)

| Variable | Required | Meaning |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | yes | Token from @BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | yes | Any random string (A-Z a-z 0-9 _ -, up to 256 chars). Telegram sends it back in `X-Telegram-Bot-Api-Secret-Token`; the webhook returns 401 otherwise |
| `DEFAULT_ORG_ID` | no | Organization that receives Telegram leads. Default: the oldest organization |
| `ALLOW_SIMULATE` | no | `1` enables the "Simulate incoming message" button in production (always on in `npm run dev`) |
| `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_*` | yes | Already needed by the app; the webhook uses the secret client |

## Setup steps

1. In Telegram open @BotFather, send `/newbot`, copy the token into `TELEGRAM_BOT_TOKEN`.
2. Generate a secret (`openssl rand -hex 24`) into `TELEGRAM_WEBHOOK_SECRET`.
3. Deploy (Vercel gives an https `*.vercel.app` address) or open a tunnel locally
   (`cloudflared tunnel --url http://localhost:3000` or `ngrok http 3000`).
4. Sign in as `admin@oqu.kz`, open **Admin > Telegram** (`/admin/telegram`), paste the public https base URL, press
   **Register webhook**. It calls `setWebhook` with `secret_token`, `allowed_updates: ["message"]`, `drop_pending_updates: true`.
5. Check the page: bot name, webhook URL, `pending_update_count`, `last_error_message`.
6. Write to the bot from your phone. The chat appears in **Inbox** in real time.

Notes
- Telegram needs HTTPS on ports 443/80/88/8443; redirects are not followed.
- A bot cannot write first: a client must press Start / send a message once. Otherwise sending fails with 403 and the
  message is shown as "Not delivered" (client has not started the bot).
- Long polling is not implemented. For local work either use a tunnel or the simulator below.
- Use two bots (dev and prod) so a local webhook does not steal updates from the deployed one.

## What the webhook does (`src/lib/telegram/handle-update.ts`)

dedupe by `update_id` (table `telegram_updates`) > find or create contact by `telegram_chat_id` (new contact: owner = least
loaded active manager, deal "Telegram lead" in stage `new`) > find or create conversation > store message, bump
`unread_count` > greeting with privacy note in the user's `language_code` for new users.
Bad payloads return 200; internal failures roll back the dedupe row and return 500 so Telegram retries.

## Plan B: simulator (no Telegram / no Wi-Fi)

Inbox > **Simulate incoming message** (admin/head only): name, language, text. It builds a fake Update with a negative
chat id and runs the same handler; the conversation has channel `simulated`, replies are just stored as sent.
Endpoint: `POST /api/dev/simulate` `{name, language, text}`, requires a signed-in admin/head session.

## Demo checklist

- [ ] Env vars set, `/admin/telegram` shows bot name and webhook URL, no last error
- [ ] Send a message from the phone: conversation appears without reload, toast shown for other open chats
- [ ] Reply from CRM: message arrives in Telegram, status checkmarks
- [ ] AI reply draft, template insert, assign to manager, close/reopen
- [ ] Simulator works as fallback (log in as head, press the button)
- [ ] Switch language EN/RU/KK
