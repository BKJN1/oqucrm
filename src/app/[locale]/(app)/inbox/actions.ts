"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isHeadOrAdmin, requireRole, requireUser } from "@/lib/auth";
import { must, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { sendFile as tgSendFile, sendMessage as tgSendMessage } from "@/lib/telegram/api";
import { isSimulatedChatId } from "@/lib/telegram/types";

const refresh = () => revalidatePath("/[locale]/inbox", "page");

/** Business errors that map to keys of the `errors` namespace (runAction only knows zod/forbidden/pg codes). */
class ActionError extends Error {
  constructor(public key: string) {
    super(key);
  }
}

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  let known: string | null = null;
  const res = await runAction(async () => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ActionError) {
        known = e.key;
        return undefined as T;
      }
      throw e;
    }
  });
  return known ? { ok: false, error: known } : res;
}

/** Like must(), but also rejects a missing row (single()/maybeSingle() types allow null). */
function mustRow<T>(res: { data: T; error: { code?: string; message: string } | null }): NonNullable<T> {
  const data = must(res);
  if (data === null || data === undefined) throw new ActionError("notFound");
  return data;
}

const id = z.uuid();
const bodySchema = z.string().trim().min(1).max(8000);

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** Fields we need to deliver a message: channel + the contact's Telegram chat. */
async function loadConversation(supabase: SupabaseClient, conversationId: string) {
  const { data } = await supabase
    .from("conversations")
    .select("id, channel, assignee_id, status, contact_id, contact:contacts(id, telegram_chat_id, owner_id)")
    .eq("id", conversationId)
    .maybeSingle();
  if (!data) throw new ActionError("notFound");
  const contact = (Array.isArray(data.contact) ? data.contact[0] : data.contact) as {
    id: string;
    telegram_chat_id: number | null;
    owner_id: string | null;
  } | null;
  return { ...data, contact };
}

/**
 * Delivers an already stored 'pending' message and records the outcome (sent / failed + error).
 * 'simulated' conversations have no real channel: the message is simply marked as sent.
 */
async function deliver(
  supabase: SupabaseClient,
  message: { id: string; body: string },
  conv: { channel: string; contact: { telegram_chat_id: number | null } | null },
) {
  let status: "sent" | "failed" = "sent";
  let error: string | null = null;
  let tgId: number | null = null;

  const chatId = conv.contact?.telegram_chat_id ?? null;
  if (conv.channel === "telegram" && !isSimulatedChatId(chatId)) {
    if (chatId === null) {
      status = "failed";
      error = "telegramNotStarted";
    } else {
      const res = await tgSendMessage(chatId, message.body);
      if (res.ok) tgId = res.messageId;
      else {
        status = "failed";
        error = res.error;
      }
    }
  }

  must(await supabase.from("messages").update({ status, error, tg_message_id: tgId }).eq("id", message.id));
  return { status, error };
}

/** Insert out message as 'pending' -> deliver -> update status. Unassigned conversations are taken by the sender. */
export async function sendMessage(input: { conversationId: string; body: string }): Promise<
  ActionResult<{ status: "sent" | "failed"; error: string | null; messageId: string }>
> {
  return run(async () => {
    const user = await requireUser();
    const data = z.object({ conversationId: id, body: bodySchema }).parse(input);
    const supabase = await createClient();
    const conv = await loadConversation(supabase, data.conversationId);

    const inserted = mustRow(
      await supabase
        .from("messages")
        .insert({ conversation_id: conv.id, direction: "out", body: data.body, sender_id: user.id, status: "pending" })
        .select("id, body")
        .single(),
    );
    const outcome = await deliver(supabase, inserted, conv);

    await touchConversation(supabase, conv, user.id, data.body);

    refresh();
    return { ...outcome, messageId: inserted.id };
  });
}

/** Replying claims an unassigned conversation (and its ownerless contact) for the sender. */
async function touchConversation(
  supabase: SupabaseClient,
  conv: { id: string; assignee_id: string | null; contact: { id: string; owner_id: string | null } | null },
  userId: string,
  preview: string,
) {
  const patch: Record<string, unknown> = {
    last_message_at: new Date().toISOString(),
    last_message_preview: preview.slice(0, 200),
    unread_count: 0,
  };
  if (!conv.assignee_id) {
    patch.assignee_id = userId;
    if (conv.contact && !conv.contact.owner_id) {
      await supabase.from("contacts").update({ owner_id: userId }).eq("id", conv.contact.id);
    }
  }
  must(await supabase.from("conversations").update(patch).eq("id", conv.id));
}

/** Largest file we accept: Vercel limits a request body to about 4.5 MB. */
const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

/**
 * Sends a photo or a file from the manager to the client (multipart FormData: conversationId, file, caption).
 * Photos (jpeg, png, webp) go as photos, everything else as a document. Telegram keeps the file; we keep the file_id.
 */
export async function sendAttachment(form: FormData): Promise<ActionResult<{ status: "sent" | "failed"; error: string | null; messageId: string }>> {
  return run(async () => {
    const user = await requireUser();
    const data = z
      .object({ conversationId: id, caption: z.string().trim().max(1000) })
      .parse({ conversationId: form.get("conversationId"), caption: form.get("caption") ?? "" });
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new ActionError("fileEmpty");
    if (file.size > MAX_ATTACHMENT_BYTES) throw new ActionError("fileTooLarge");
    const kind = /^image\/(jpeg|png|webp)$/.test(file.type) ? "photo" : "document";
    const name = file.name.slice(0, 120) || (kind === "photo" ? "photo" : "file");

    const supabase = await createClient();
    const conv = await loadConversation(supabase, data.conversationId);
    const body = data.caption || (kind === "photo" ? "📎 photo" : name);
    const attachment = { kind, name, mime: file.type || null, size: file.size };

    const inserted = mustRow(
      await supabase
        .from("messages")
        .insert({ conversation_id: conv.id, direction: "out", body, sender_id: user.id, status: "pending", attachment })
        .select("id")
        .single(),
    );

    let status: "sent" | "failed" = "sent";
    let error: string | null = null;
    let tgId: number | null = null;
    let fileId: string | null = null;
    const chatId = conv.contact?.telegram_chat_id ?? null;
    if (conv.channel === "telegram" && !isSimulatedChatId(chatId)) {
      if (chatId === null) {
        status = "failed";
        error = "telegramNotStarted";
      } else {
        const res = await tgSendFile(chatId, file, kind, data.caption || undefined);
        if (res.ok) {
          tgId = res.messageId;
          fileId = res.fileId;
        } else {
          status = "failed";
          error = res.error;
        }
      }
    }
    must(
      await supabase
        .from("messages")
        .update({ status, error, tg_message_id: tgId, attachment: fileId ? { ...attachment, file_id: fileId } : attachment })
        .eq("id", inserted.id),
    );
    await touchConversation(supabase, conv, user.id, data.caption || `📎 ${name}`);

    refresh();
    return { status, error, messageId: inserted.id };
  });
}

/** Re-send a failed outgoing message. */
export async function retryFailedMessage(input: { messageId: string }): Promise<ActionResult<{ status: "sent" | "failed"; error: string | null }>> {
  return run(async () => {
    await requireUser();
    const { messageId } = z.object({ messageId: id }).parse(input);
    const supabase = await createClient();
    const msg = mustRow(
      await supabase.from("messages").select("id, body, direction, status, conversation_id, attachment").eq("id", messageId).single(),
    );
    // A failed file has no stored copy to resend: the manager attaches it again.
    if (msg.attachment) throw new ActionError("fileRetry");
    if (msg.direction !== "out" || msg.status !== "failed") throw Object.assign(new Error("not retryable"), { code: "42501" });
    const conv = await loadConversation(supabase, msg.conversation_id);
    must(await supabase.from("messages").update({ status: "pending", error: null }).eq("id", msg.id));
    const outcome = await deliver(supabase, msg, conv);
    refresh();
    return outcome;
  });
}

/** Opens the conversation: unread badge goes to zero. */
export async function markRead(input: { conversationId: string }): Promise<ActionResult<void>> {
  return run(async () => {
    await requireUser();
    const { conversationId } = z.object({ conversationId: id }).parse(input);
    const supabase = await createClient();
    must(await supabase.from("conversations").update({ unread_count: 0 }).eq("id", conversationId));
    refresh();
  });
}

/** "Mark as unread" so a manager can come back to the chat later. */
export async function markUnread(input: { conversationId: string }): Promise<ActionResult<void>> {
  return run(async () => {
    await requireUser();
    const { conversationId } = z.object({ conversationId: id }).parse(input);
    const supabase = await createClient();
    must(await supabase.from("conversations").update({ unread_count: 1 }).eq("id", conversationId));
    refresh();
  });
}

/**
 * head/admin: assign to any active manager (or null = unassign).
 * manager: may only take an unassigned conversation for themselves.
 * The contact owner follows the assignee, because managers only see contacts they own (RLS).
 */
export async function assignConversation(input: { conversationId: string; assigneeId: string | null }): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireUser();
    const data = z.object({ conversationId: id, assigneeId: id.nullable() }).parse(input);
    const supabase = await createClient();
    const conv = await loadConversation(supabase, data.conversationId);

    if (!isHeadOrAdmin(user)) {
      if (data.assigneeId !== user.id || conv.assignee_id) throw Object.assign(new Error("forbidden"), { code: "42501" });
    }
    if (data.assigneeId) {
      const target = await supabase.from("profiles").select("id, is_active").eq("id", data.assigneeId).maybeSingle();
      if (!target.data?.is_active) throw new ActionError("notFound");
    }

    must(await supabase.from("conversations").update({ assignee_id: data.assigneeId }).eq("id", conv.id));
    if (data.assigneeId && conv.contact && conv.contact.owner_id !== data.assigneeId) {
      must(await supabase.from("contacts").update({ owner_id: data.assigneeId }).eq("id", conv.contact.id));
    }
    refresh();
  });
}

export async function closeConversation(input: { conversationId: string }): Promise<ActionResult<void>> {
  return setStatus(input.conversationId, "closed");
}

export async function reopenConversation(input: { conversationId: string }): Promise<ActionResult<void>> {
  return setStatus(input.conversationId, "open");
}

async function setStatus(conversationId: string, status: "open" | "closed"): Promise<ActionResult<void>> {
  return run(async () => {
    await requireUser();
    const parsed = id.parse(conversationId);
    const supabase = await createClient();
    must(await supabase.from("conversations").update({ status }).eq("id", parsed));
    refresh();
  });
}

/** Own outgoing messages only; head/admin can delete any (enforced by RLS policy messages_delete). */
export async function deleteMessage(input: { messageId: string }): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireUser();
    const { messageId } = z.object({ messageId: id }).parse(input);
    const supabase = await createClient();
    const msg = mustRow(
      await supabase.from("messages").select("id, direction, sender_id").eq("id", messageId).single());
    if (!isHeadOrAdmin(user) && !(msg.direction === "out" && msg.sender_id === user.id)) {
      throw Object.assign(new Error("forbidden"), { code: "42501" });
    }
    const res = await supabase.from("messages").delete().eq("id", messageId).select("id");
    must(res);
    if (!res.data?.length) throw Object.assign(new Error("forbidden"), { code: "42501" });
    refresh();
  });
}

/** Opens a conversation for an existing contact that has a Telegram chat (real or simulated). */
export async function startConversation(input: { contactId: string }): Promise<ActionResult<{ conversationId: string }>> {
  return run(async () => {
    const user = await requireUser();
    const { contactId } = z.object({ contactId: id }).parse(input);
    const supabase = await createClient();
    const contact = mustRow(
      await supabase.from("contacts").select("id, telegram_chat_id, owner_id").eq("id", contactId).single(),
    );
    if (contact.telegram_chat_id === null) throw new ActionError("telegramNotStarted");
    const channel = isSimulatedChatId(contact.telegram_chat_id) ? "simulated" : "telegram";

    const existing = await supabase.from("conversations").select("id").eq("contact_id", contactId).eq("channel", channel).maybeSingle();
    if (existing.data) {
      must(await supabase.from("conversations").update({ status: "open" }).eq("id", existing.data.id));
      refresh();
      return { conversationId: existing.data.id as string };
    }
    const created = mustRow(
      await supabase
        .from("conversations")
        .insert({ contact_id: contactId, channel, assignee_id: contact.owner_id ?? user.id })
        .select("id")
        .single(),
    );
    refresh();
    return { conversationId: created.id as string };
  });
}

/** Creates a lead deal in the first pipeline stage for the contact of a conversation. */
export async function createDealForContact(input: { contactId: string; title?: string }): Promise<ActionResult<{ dealId: string }>> {
  return run(async () => {
    const user = await requireUser();
    const data = z.object({ contactId: id, title: z.string().trim().min(1).max(200).optional() }).parse(input);
    const supabase = await createClient();
    const contact = mustRow(
      await supabase.from("contacts").select("id, full_name, owner_id").eq("id", data.contactId).single());
    const stage = mustRow(
      await supabase.from("pipeline_stages").select("id").eq("code", "new").limit(1).maybeSingle(),
    );
    if (!stage) throw new ActionError("notFound");
    const deal = mustRow(
      await supabase
        .from("deals")
        .insert({
          contact_id: contact.id,
          stage_id: stage.id,
          owner_id: contact.owner_id ?? user.id,
          title: data.title ?? `Telegram lead — ${contact.full_name}`,
        })
        .select("id")
        .single(),
    );
    revalidatePath("/[locale]/deals", "page");
    refresh();
    return { dealId: deal.id as string };
  });
}

const templateSchema = z.object({
  title: z.string().trim().min(1).max(100),
  body: bodySchema,
  language: z.enum(["en", "ru", "kk"]),
});

/** Reply templates are managed by head/admin (RLS: templates_write). */
export async function createTemplate(input: z.input<typeof templateSchema>): Promise<ActionResult<void>> {
  return run(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const data = templateSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("message_templates").insert(data));
    refresh();
  });
}

export async function deleteTemplate(input: { templateId: string }): Promise<ActionResult<void>> {
  return run(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const { templateId } = z.object({ templateId: id }).parse(input);
    const supabase = await createClient();
    must(await supabase.from("message_templates").delete().eq("id", templateId));
    refresh();
  });
}
