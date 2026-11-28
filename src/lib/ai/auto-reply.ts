import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage } from "@/lib/telegram/api";
import { isSimulatedChatId } from "@/lib/telegram/types";
import { aiMode, aiTextStream, replyModel } from "./client";
import { loadConversation, loadOrgContext } from "./context";
import { replyPrompt } from "./features";
import type { Db } from "./insights";
import { FALLBACK_REPLY, mockReply } from "./mock";

/** Hard cap on automatic replies per organization per hour (cost and runaway-loop guard). */
export const AUTO_REPLY_HOURLY_LIMIT = 30;

export type AutoReplyResult = "off" | "limit" | "skipped" | "sent" | "failed";

/**
 * Called after an inbound Telegram message is stored. If the admin turned auto-reply on for this
 * moment (always, or inside a night/lunch window), the AI answers the client directly and the
 * message is stored with is_auto = true so managers see what was said.
 * Runs with the secret key (webhook has no user), so every query is scoped by orgId.
 */
export async function maybeAutoReply(orgId: string, conversationId: string): Promise<AutoReplyResult> {
  const admin = createAdminClient();
  const db = admin as unknown as Db;

  const { data: active } = await admin.rpc("auto_reply_active", { p_org: orgId });
  if (!active) return "off";

  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("org_id", orgId)
    .eq("is_auto", true)
    .gte("created_at", hourAgo);
  if ((count ?? 0) >= AUTO_REPLY_HOURLY_LIMIT) return "limit";

  const ctx = await loadConversation(db, conversationId);
  const lastIn = ctx?.messages.findLast((m) => m.direction === "in");
  if (!ctx || !lastIn) return "skipped";
  // Already answered after the client's last message (by a manager or an earlier auto-reply)?
  // The bot's greeting to a new client has no sender and is not an answer.
  const { count: answered } = await admin
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("conversation_id", conversationId)
    .eq("direction", "out")
    .gt("created_at", lastIn.created_at)
    .or("sender_id.not.is.null,is_auto.eq.true");
  if ((answered ?? 0) > 0) return "skipped";
  const org = await loadOrgContext(db, orgId, { service: true });

  // Generate (live Claude, or the offline mock); any failure falls back to a safe template.
  let text = "";
  if (aiMode() !== "cache_only") {
    try {
      const { system, user } = replyPrompt(ctx, org, { auto: true });
      for await (const chunk of aiTextStream({ model: replyModel(), system, user, mockText: mockReply(ctx.lang, ctx.messages, org.courses, org.groups) })) {
        text += chunk;
      }
    } catch (e) {
      console.warn("[auto-reply] AI failed:", (e as Error).message);
      text = "";
    }
  }
  text = text.trim() || FALLBACK_REPLY[ctx.lang];

  const { data: conv } = await admin
    .from("conversations")
    .select("channel, contact:contacts(telegram_chat_id)")
    .eq("id", conversationId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!conv) return "skipped";
  const contact = (Array.isArray(conv.contact) ? conv.contact[0] : conv.contact) as { telegram_chat_id: number | null } | null;
  const chatId = contact?.telegram_chat_id ?? null;

  let status: "sent" | "failed" = "sent";
  let error: string | null = null;
  let tgId: number | null = null;
  if (conv.channel === "telegram" && chatId !== null && !isSimulatedChatId(chatId)) {
    const res = await sendMessage(chatId, text);
    if (res.ok) tgId = res.messageId;
    else {
      status = "failed";
      error = res.error;
    }
  }

  await admin.from("messages").insert({
    org_id: orgId,
    conversation_id: conversationId,
    direction: "out",
    body: text,
    is_auto: true,
    tg_message_id: tgId,
    status,
    error,
  });
  // The client got an answer, but the conversation stays unread so a manager follows up in the morning.
  await admin
    .from("conversations")
    .update({ last_message_at: new Date().toISOString(), last_message_preview: text.slice(0, 200) })
    .eq("id", conversationId);
  return status;
}
