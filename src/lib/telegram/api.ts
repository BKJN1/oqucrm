import "server-only";

/**
 * Minimal Telegram Bot API client on top of raw fetch (no library).
 * Docs: https://core.telegram.org/bots/api
 */

const TG_LIMIT = 4096;

type TgResponse<T> = {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number };
};

export type TgUser = { id: number; is_bot: boolean; first_name: string; username?: string };
export type TgWebhookInfo = {
  url: string;
  pending_update_count: number;
  last_error_date?: number;
  last_error_message?: string;
  allowed_updates?: string[];
};

export type TgCallResult<T> =
  | { ok: true; result: T }
  | { ok: false; code: number; description: string; retryAfter?: number };

export function getBotToken(): string | undefined {
  return process.env.TELEGRAM_BOT_TOKEN || undefined;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One raw call to the Bot API. Never throws: network errors become {ok:false, code:0}. */
async function call<T>(method: string, body?: Record<string, unknown>): Promise<TgCallResult<T>> {
  const token = getBotToken();
  if (!token) return { ok: false, code: 0, description: "TELEGRAM_BOT_TOKEN is not set" };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
      cache: "no-store",
    });
    const json = (await res.json()) as TgResponse<T>;
    if (json.ok && json.result !== undefined) return { ok: true, result: json.result };
    return {
      ok: false,
      code: json.error_code ?? res.status,
      description: json.description ?? "Unknown Telegram error",
      retryAfter: json.parameters?.retry_after,
    };
  } catch (e) {
    return { ok: false, code: 0, description: e instanceof Error ? e.message : "Network error" };
  }
}

/** Telegram limits text to 4096 chars: split on paragraph / line / space boundaries when possible. */
export function splitText(text: string, limit = TG_LIMIT): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n\n", limit);
    if (cut < limit / 2) cut = rest.lastIndexOf("\n", limit);
    if (cut < limit / 2) cut = rest.lastIndexOf(" ", limit);
    if (cut < limit / 2) cut = limit;
    parts.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest.length > 0) parts.push(rest);
  return parts;
}

export type SendResult =
  | { ok: true; messageId: number }
  /** error === "telegramNotStarted" -> 403 (user never pressed Start or blocked the bot); key exists in `errors` namespace. */
  | { ok: false; error: string };

/** Sends one chunk; on 429 waits retry_after seconds and retries exactly once. */
async function sendChunk(chatId: number, text: string): Promise<SendResult> {
  let res = await call<{ message_id: number }>("sendMessage", { chat_id: chatId, text });
  if (!res.ok && res.code === 429) {
    await sleep(Math.min(res.retryAfter ?? 1, 10) * 1000);
    res = await call<{ message_id: number }>("sendMessage", { chat_id: chatId, text });
  }
  if (res.ok) return { ok: true, messageId: res.result.message_id };
  if (res.code === 403) return { ok: false, error: "telegramNotStarted" };
  return { ok: false, error: res.description };
}

/** Send text to a chat. Returns the id of the last chunk. */
export async function sendMessage(chatId: number, text: string): Promise<SendResult> {
  const chunks = splitText(text);
  let last: SendResult = { ok: false, error: "empty" };
  for (const chunk of chunks) {
    last = await sendChunk(chatId, chunk);
    if (!last.ok) return last;
  }
  return last;
}

export type SendFileResult =
  | { ok: true; messageId: number; fileId: string }
  | { ok: false; error: string };

/**
 * Uploads a photo or a document to a chat (multipart). Telegram keeps the file; we store only the returned file_id,
 * so our own /api/telegram/file route can show it later exactly like a file the client sent.
 */
export async function sendFile(chatId: number, file: File, kind: "photo" | "document", caption?: string): Promise<SendFileResult> {
  const token = getBotToken();
  if (!token) return { ok: false, error: "TELEGRAM_BOT_TOKEN is not set" };
  const form = new FormData();
  form.set("chat_id", String(chatId));
  if (caption) form.set("caption", caption.slice(0, 1024));
  form.set(kind, file, file.name);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${kind === "photo" ? "sendPhoto" : "sendDocument"}`, {
      method: "POST",
      body: form,
      cache: "no-store",
    });
    const json = (await res.json()) as TgResponse<{ message_id: number; photo?: { file_id: string }[]; document?: { file_id: string } }>;
    if (json.ok && json.result) {
      const fileId = kind === "photo" ? json.result.photo?.at(-1)?.file_id : json.result.document?.file_id;
      if (fileId) return { ok: true, messageId: json.result.message_id, fileId };
      return { ok: false, error: "Telegram returned no file id" };
    }
    if ((json.error_code ?? res.status) === 403) return { ok: false, error: "telegramNotStarted" };
    return { ok: false, error: json.description ?? "Unknown Telegram error" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}

export const getMe = () => call<TgUser>("getMe");
export const getWebhookInfo = () => call<TgWebhookInfo>("getWebhookInfo");
export const deleteWebhook = (dropPending = false) => call<boolean>("deleteWebhook", { drop_pending_updates: dropPending });

/** Registers the webhook. Telegram will send the secret back in X-Telegram-Bot-Api-Secret-Token. */
export function setWebhook(url: string, secretToken: string) {
  return call<boolean>("setWebhook", {
    url,
    secret_token: secretToken,
    allowed_updates: ["message"],
    drop_pending_updates: true,
  });
}

/**
 * Downloads a file the client sent (photo / document, max 20 MB per Bot API). The bot token stays on
 * the server: the browser only ever sees our own /api/telegram/file route.
 */
export async function downloadFile(fileId: string): Promise<Response | null> {
  const info = await call<{ file_path?: string }>("getFile", { file_id: fileId });
  const token = getBotToken();
  if (!info.ok || !info.result.file_path || !token) return null;
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${info.result.file_path}`, { cache: "no-store" });
  return res.ok ? res : null;
}
