"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireRole, requireUser } from "@/lib/auth";
import { must, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { sendMessage as tgSendMessage } from "@/lib/telegram/api";
import { isSimulatedChatId } from "@/lib/telegram/types";

type Db = Awaited<ReturnType<typeof createClient>>;
type Lang = "en" | "ru" | "kk";

const METHODS = ["cash", "card", "kaspi", "transfer"] as const;

function refresh() {
  revalidatePath("/[locale]/inbox", "page");
  revalidatePath("/[locale]/payments", "layout");
  revalidatePath("/[locale]/deals", "layout");
  revalidatePath("/[locale]/contacts", "layout");
}

const clientLang = (code: string | null | undefined): Lang => {
  const c = code?.slice(0, 2).toLowerCase();
  return c === "kk" || c === "en" ? c : "ru";
};

/**
 * Writes a message from the manager to the client's chat (Telegram or simulated) and records it.
 * Returns the delivery status; a failed delivery never rolls back the invoice itself.
 */
async function postToChat(db: Db, userId: string, conversationId: string, body: string) {
  const { data: conv } = await db
    .from("conversations")
    .select("id, channel, contact:contacts(telegram_chat_id)")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conv) return "failed" as const;
  const contact = (Array.isArray(conv.contact) ? conv.contact[0] : conv.contact) as { telegram_chat_id: number | null } | null;
  const chatId = contact?.telegram_chat_id ?? null;

  let status: "sent" | "failed" = "sent";
  let error: string | null = null;
  let tgId: number | null = null;
  if (conv.channel === "telegram" && !isSimulatedChatId(chatId)) {
    if (chatId === null) {
      status = "failed";
      error = "telegramNotStarted";
    } else {
      const res = await tgSendMessage(chatId, body);
      if (res.ok) tgId = res.messageId;
      else {
        status = "failed";
        error = res.error;
      }
    }
  }
  await db.from("messages").insert({ conversation_id: conversationId, direction: "out", body, sender_id: userId, status, error, tg_message_id: tgId });
  await db
    .from("conversations")
    .update({ last_message_at: new Date().toISOString(), last_message_preview: body.slice(0, 200), unread_count: 0 })
    .eq("id", conversationId);
  return status;
}

async function invoiceText(db: Db, lang: Lang, inv: { number: number; description: string; amount_kzt: number }) {
  const t = await getTranslations({ locale: lang, namespace: "inbox.invoice.client" });
  const { data: org } = await db.from("organizations").select("payment_details").maybeSingle();
  const amount = inv.amount_kzt.toLocaleString("ru-RU");
  return [
    t("bill", { number: inv.number, description: inv.description, amount }),
    org?.payment_details ? t("payTo", { details: org.payment_details }) : null,
    t("sendReceipt"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

const createSchema = z.object({
  contactId: z.uuid(),
  conversationId: z.uuid().nullable().optional(),
  dealId: z.uuid().nullable().optional(),
  groupId: z.uuid().nullable().optional(),
  description: z.string().trim().min(1).max(200),
  amountKzt: z.coerce.number().int().min(1).max(100_000_000),
  lessons: z.coerce.number().int().min(0).max(1000).default(0),
  send: z.boolean().default(true),
});

/** 1) Issue an invoice and (by default) send it to the client's chat with the payment details. */
export async function createInvoice(input: z.input<typeof createSchema>): Promise<ActionResult<{ invoiceId: string; delivery: "sent" | "failed" | "skipped" }>> {
  return runAction(async () => {
    const user = await requireUser();
    const v = createSchema.parse(input);
    const db = await createClient();
    const inv = must(
      await db
        .from("invoices")
        .insert({
          contact_id: v.contactId,
          conversation_id: v.conversationId ?? null,
          deal_id: v.dealId ?? null,
          group_id: v.groupId ?? null,
          description: v.description,
          amount_kzt: v.amountKzt,
          lessons: v.groupId ? v.lessons : 0,
          created_by: user.id,
        })
        .select("id, number, description, amount_kzt, contact:contacts(language_code)")
        .single(),
    );
    let delivery: "sent" | "failed" | "skipped" = "skipped";
    if (v.send && v.conversationId) {
      const contact = (Array.isArray(inv.contact) ? inv.contact[0] : inv.contact) as { language_code: string | null } | null;
      delivery = await postToChat(db, user.id, v.conversationId, await invoiceText(db, clientLang(contact?.language_code), inv));
    }
    refresh();
    return { invoiceId: inv.id as string, delivery };
  });
}

async function loadInvoice(db: Db, invoiceId: string) {
  return must(
    await db
      .from("invoices")
      .select("id, number, description, amount_kzt, status, conversation_id, contact:contacts(language_code)")
      .eq("id", invoiceId)
      .single(),
  );
}
const langOf = (inv: { contact: unknown }) => {
  const c = (Array.isArray(inv.contact) ? inv.contact[0] : inv.contact) as { language_code: string | null } | null;
  return clientLang(c?.language_code);
};

const paidSchema = z.object({ invoiceId: z.uuid(), method: z.enum(METHODS).default("kaspi"), notifyClient: z.boolean().default(true) });

/**
 * 2) The client sent the receipt: record the payment. In one DB transaction (mark_invoice_paid):
 * payment row -> lessons credited to the group -> invoice paid -> deal moved to the won stage ("Paid").
 */
export async function markInvoicePaid(input: z.input<typeof paidSchema>): Promise<ActionResult<{ paymentId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const v = paidSchema.parse(input);
    const db = await createClient();
    const inv = await loadInvoice(db, v.invoiceId);
    const paymentId = must(await db.rpc("mark_invoice_paid", { p_invoice: v.invoiceId, p_method: v.method })) as string;
    if (v.notifyClient && inv.conversation_id) {
      const t = await getTranslations({ locale: langOf(inv), namespace: "inbox.invoice.client" });
      await postToChat(db, user.id, inv.conversation_id, t("paidThanks", { number: inv.number, amount: inv.amount_kzt.toLocaleString("ru-RU") }));
    }
    refresh();
    return { paymentId };
  });
}

/** 3) Cancel a pending invoice (wrong amount, client changed their mind). */
export async function cancelInvoice(input: { invoiceId: string; notifyClient?: boolean }): Promise<ActionResult<void>> {
  return runAction(async () => {
    const user = await requireUser();
    const v = z.object({ invoiceId: z.uuid(), notifyClient: z.boolean().default(false) }).parse(input);
    const db = await createClient();
    const inv = await loadInvoice(db, v.invoiceId);
    if (inv.status !== "pending") throw Object.assign(new Error("not pending"), { code: "55000" });
    must(await db.from("invoices").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", v.invoiceId).eq("status", "pending").select("id").single());
    if (v.notifyClient && inv.conversation_id) {
      const t = await getTranslations({ locale: langOf(inv), namespace: "inbox.invoice.client" });
      await postToChat(db, user.id, inv.conversation_id, t("cancelled", { number: inv.number }));
    }
    refresh();
  });
}

/** 4) Send a pending invoice to the chat again (reminder). */
export async function resendInvoice(input: { invoiceId: string }): Promise<ActionResult<{ delivery: "sent" | "failed" }>> {
  return runAction(async () => {
    const user = await requireUser();
    const { invoiceId } = z.object({ invoiceId: z.uuid() }).parse(input);
    const db = await createClient();
    const inv = await loadInvoice(db, invoiceId);
    if (inv.status !== "pending" || !inv.conversation_id) throw Object.assign(new Error("not pending"), { code: "55000" });
    const delivery = await postToChat(db, user.id, inv.conversation_id, await invoiceText(db, langOf(inv), inv));
    refresh();
    return { delivery };
  });
}

/** 5) Admin: delete an invoice record (the payment, if any, stays). */
export async function deleteInvoice(input: { invoiceId: string }): Promise<ActionResult<void>> {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const { invoiceId } = z.object({ invoiceId: z.uuid() }).parse(input);
    const db = await createClient();
    must(await db.from("invoices").delete().eq("id", invoiceId));
    refresh();
  });
}
