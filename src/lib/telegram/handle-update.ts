import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { maybeAutoReply } from "@/lib/ai/auto-reply";
import { sendMessage } from "./api";
import { greetingFor, pickLocale } from "./greeting";
import { isSimulatedChatId, type TgUpdate } from "./types";

export type HandleResult =
  | { status: "ignored"; reason: string }
  | { status: "duplicate" }
  | { status: "ok"; conversationId: string; contactId: string; newContact: boolean };

type Options = {
  /** Force the organization (simulate endpoint uses the signed-in user's org). */
  orgId?: string;
};

type Admin = ReturnType<typeof createAdminClient>;

/** Organization that owns Telegram leads: env DEFAULT_ORG_ID, else the oldest organization. */
async function resolveOrgId(db: Admin, forced?: string): Promise<string | null> {
  if (forced) return forced;
  const envId = process.env.DEFAULT_ORG_ID;
  if (envId) return envId;
  const { data } = await db.from("organizations").select("id").order("created_at").limit(1).maybeSingle();
  return data?.id ?? null;
}

/** Active manager with the fewest contacts (simple load balancing). Null when there are no managers. */
async function leastLoadedManager(db: Admin, orgId: string): Promise<string | null> {
  const { data: managers } = await db
    .from("profiles")
    .select("id")
    .eq("org_id", orgId)
    .eq("role", "manager")
    .eq("is_active", true);
  if (!managers?.length) return null;

  const { data: owned } = await db
    .from("contacts")
    .select("owner_id")
    .eq("org_id", orgId)
    .in(
      "owner_id",
      managers.map((m) => m.id),
    );
  const load = new Map<string, number>(managers.map((m) => [m.id as string, 0]));
  for (const row of owned ?? []) load.set(row.owner_id as string, (load.get(row.owner_id as string) ?? 0) + 1);
  return [...load.entries()].sort((a, b) => a[1] - b[1])[0][0];
}

/**
 * Core of the Telegram integration. Used by the webhook route AND the dev simulator,
 * so both paths create exactly the same rows.
 * Steps: dedupe -> contact -> conversation -> message (+ deal for a brand new contact).
 */
export async function handleUpdate(update: TgUpdate, options: Options = {}): Promise<HandleResult> {
  const msg = update.message;
  // Private text messages, photos and documents (e.g. a payment receipt) are handled; groups, stickers, edits are ignored.
  const hasText = typeof msg?.text === "string" && !!msg.text.trim();
  if (!msg || msg.chat.type !== "private" || !(hasText || attachmentOf(msg)) || msg.from?.is_bot) {
    return { status: "ignored", reason: "not a private text, photo or document message" };
  }

  const db = createAdminClient();

  // 1. Dedupe by update_id (Telegram retries when we answer non-2xx).
  const { error: dupError } = await db.from("telegram_updates").insert({ update_id: update.update_id });
  if (dupError) {
    if (dupError.code === "23505") return { status: "duplicate" };
    throw dupError;
  }

  try {
    return await processMessage(db, update, options);
  } catch (e) {
    // Roll the dedupe row back so Telegram's retry is processed instead of dropped.
    await db.from("telegram_updates").delete().eq("update_id", update.update_id);
    throw e;
  }
}

export type Attachment = { kind: "photo" | "document"; file_id: string; name: string | null; mime: string | null; size: number | null };

/** Largest photo size, or the document. Files stay on Telegram's servers; we keep only the file_id. */
function attachmentOf(msg: NonNullable<TgUpdate["message"]>): Attachment | null {
  const photo = msg.photo?.at(-1);
  if (photo) return { kind: "photo", file_id: photo.file_id, name: null, mime: "image/jpeg", size: photo.file_size ?? null };
  if (msg.document) {
    const d = msg.document;
    return { kind: "document", file_id: d.file_id, name: d.file_name ?? null, mime: d.mime_type ?? null, size: d.file_size ?? null };
  }
  return null;
}

async function processMessage(db: Admin, update: TgUpdate, options: Options): Promise<HandleResult> {
  const msg = update.message!;
  const attachment = attachmentOf(msg);
  // Attachments are stored with their caption (or a file label) as the message text.
  const text = (msg.text ?? msg.caption ?? "").trim() || (attachment ? `📎 ${attachment.name ?? (attachment.kind === "photo" ? "photo" : "file")}` : "");
  const chatId = msg.chat.id;
  const simulated = isSimulatedChatId(chatId);
  const channel = simulated ? "simulated" : "telegram";

  const orgId = await resolveOrgId(db, options.orgId);
  if (!orgId) return { status: "ignored", reason: "no organization" };

  // 2. Find or create the contact by (org, telegram_chat_id).
  const { data: existing } = await db
    .from("contacts")
    .select("id, owner_id, full_name, language_code")
    .eq("org_id", orgId)
    .eq("telegram_chat_id", chatId)
    .maybeSingle();

  let contact = existing;
  let newContact = false;
  if (!contact) {
    const name =
      [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ").trim() || msg.from?.username || `Telegram ${chatId}`;
    const ownerId = await leastLoadedManager(db, orgId);
    const { data: created, error } = await db
      .from("contacts")
      .insert({
        org_id: orgId,
        owner_id: ownerId,
        full_name: name,
        source: "telegram",
        status: "lead",
        telegram_chat_id: chatId,
        telegram_username: msg.from?.username ?? null,
        language_code: msg.from?.language_code ?? null,
      })
      .select("id, owner_id, full_name, language_code")
      .single();
    if (error) throw error;
    contact = created;
    newContact = true;
  }

  // 3. Find or create the conversation (one per contact + channel).
  let { data: conversation } = await db
    .from("conversations")
    .select("id, unread_count")
    .eq("contact_id", contact.id)
    .eq("channel", channel)
    .maybeSingle();
  if (!conversation) {
    const { data: created, error } = await db
      .from("conversations")
      .insert({ org_id: orgId, contact_id: contact.id, channel, assignee_id: contact.owner_id })
      .select("id, unread_count")
      .single();
    if (error) throw error;
    conversation = created;
  }

  // 4. Store the inbound message. A bare "/start" carries no content: skip it (the greeting is stored instead).
  const startMatch = /^\/start(?:@\w+)?(?:\s+(.+))?$/i.exec(text);
  const isBareStart = !!startMatch && !startMatch[1];
  const createdAt = new Date((msg.date || Date.now() / 1000) * 1000).toISOString();
  let preview = text;
  if (!isBareStart) {
    const { error } = await db.from("messages").insert({
      org_id: orgId,
      conversation_id: conversation.id,
      direction: "in",
      body: text,
      attachment,
      tg_message_id: msg.message_id,
      status: "received",
      created_at: createdAt,
    });
    if (error) throw error;
  }

  // 5. Greet new users (or anyone pressing /start) in their language, with a short privacy note.
  if (newContact || startMatch) {
    const greeting = greetingFor(pickLocale(msg.from?.language_code));
    let status: "sent" | "failed" = "sent";
    let tgId: number | null = null;
    let err: string | null = null;
    if (!simulated) {
      const res = await sendMessage(chatId, greeting);
      if (res.ok) tgId = res.messageId;
      else {
        status = "failed";
        err = res.error;
      }
    }
    await db.from("messages").insert({
      org_id: orgId,
      conversation_id: conversation.id,
      direction: "out",
      body: greeting,
      tg_message_id: tgId,
      status,
      error: err,
      created_at: new Date(Date.parse(createdAt) + 1000).toISOString(),
    });
    if (isBareStart) preview = greeting;
  }

  // 6. Conversation summary fields; a new inbound message reopens a closed conversation.
  const { error: convError } = await db
    .from("conversations")
    .update({
      status: "open",
      last_message_at: new Date().toISOString(),
      last_message_preview: preview.slice(0, 200),
      unread_count: (conversation.unread_count ?? 0) + (isBareStart ? 0 : 1),
    })
    .eq("id", conversation.id);
  if (convError) throw convError;

  // 7. A brand new contact becomes a lead: deal in the first pipeline stage.
  if (newContact) {
    const { data: stage } = await db
      .from("pipeline_stages")
      .select("id")
      .eq("org_id", orgId)
      .eq("code", "new")
      .limit(1)
      .maybeSingle();
    if (stage) {
      await db.from("deals").insert({
        org_id: orgId,
        contact_id: contact.id,
        stage_id: stage.id,
        owner_id: contact.owner_id,
        title: `Telegram lead — ${contact.full_name}`,
      });
    }
  }

  // 8. Night / lunch / always-on AI auto-reply (admin setting). Runs after the webhook has answered Telegram.
  if (!isBareStart && !attachment) {
    const convId = conversation.id as string;
    after(async () => {
      try {
        await maybeAutoReply(orgId, convId);
      } catch (e) {
        console.error("[auto-reply] failed", e);
      }
    });
  }

  return { status: "ok", conversationId: conversation.id, contactId: contact.id, newContact };
}
