import "server-only";
import { LANGS, type ChatMsg, type ContactFacts, type CourseRef, type Lang } from "./schemas";
import { sha256, type Db } from "./insights";

const KK_LETTERS = /[әғқңөұүһі]/i;

function guessLang(text: string): Lang | null {
  if (KK_LETTERS.test(text)) return "kk";
  if (/[а-яё]/i.test(text)) return "ru";
  if (/[a-z]{3,}/i.test(text)) return "en";
  return null;
}

/** Client language: Kazakh-specific letters win, then contact.language_code, then the script of the last messages. */
export function detectLang(languageCode: string | null | undefined, messages: ChatMsg[]): Lang {
  const inbound = messages.filter((m) => m.direction === "in").slice(-3).map((m) => m.body).join(" ");
  if (KK_LETTERS.test(inbound)) return "kk";
  const code = languageCode?.slice(0, 2).toLowerCase();
  if (code && (LANGS as readonly string[]).includes(code)) return code as Lang;
  return guessLang(inbound) ?? "ru";
}

export type ConvCtx = {
  conversationId: string;
  contact: { id: string; full_name: string; phone: string | null; language_code: string | null; notes: string | null };
  messages: ChatMsg[];
  lastId: string | null;
  lang: Lang;
};

/** Conversation + contact + last 15 messages. Returns null if RLS hides it. */
export async function loadConversation(db: Db, conversationId: string): Promise<ConvCtx | null> {
  const { data: conv } = await db
    .from("conversations")
    .select("id, contact_id, contacts(id, full_name, phone, language_code, notes)")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conv) return null;
  const contact = (Array.isArray(conv.contacts) ? conv.contacts[0] : conv.contacts) as ConvCtx["contact"] | null;
  if (!contact) return null;
  const { data: rows } = await db
    .from("messages")
    .select("id, direction, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(15);
  const messages = ((rows ?? []) as ChatMsg[]).reverse();
  return { conversationId, contact, messages, lastId: messages.at(-1)?.id ?? null, lang: detectLang(contact.language_code, messages) };
}

export async function loadOrgContext(db: Db, orgId: string) {
  const [{ data: org }, { data: courses }] = await Promise.all([
    db.from("organizations").select("name, ai_profile").eq("id", orgId).maybeSingle(),
    db.from("courses").select("id, name, price_kzt, level").eq("is_active", true).order("name"),
  ]);
  const list = (courses ?? []) as CourseRef[];
  return {
    name: (org?.name as string | undefined) ?? "",
    aiProfile: (org?.ai_profile as string | null | undefined) ?? "",
    courses: list,
    /** short digest used in cache keys: changing the profile or prices invalidates cached replies */
    digest: sha256(JSON.stringify([org?.ai_profile ?? "", list])).slice(0, 16),
  };
}

export const courseLines = (courses: CourseRef[], withIds = false) =>
  courses.map((c) => `- ${c.name} - ${c.price_kzt} KZT/month${withIds ? ` (id: ${c.id})` : ""}`).join("\n") || "(no courses)";

/** Last 15 messages across all conversations of a contact (for the contact summary). */
export async function loadContactChat(db: Db, contactId: string) {
  const { data: convs } = await db.from("conversations").select("id").eq("contact_id", contactId);
  const ids = (convs ?? []).map((c: { id: string }) => c.id);
  if (!ids.length) return { messages: [] as ChatMsg[], lastId: null as string | null };
  const { data: rows } = await db
    .from("messages")
    .select("id, direction, body, created_at")
    .in("conversation_id", ids)
    .order("created_at", { ascending: false })
    .limit(15);
  const messages = ((rows ?? []) as ChatMsg[]).reverse();
  return { messages, lastId: messages.at(-1)?.id ?? null };
}

/** Hard facts from the database that the summary may only EXPLAIN, never invent. */
export async function loadContactFacts(db: Db, contactId: string): Promise<ContactFacts> {
  const [members, attendance, payments] = await Promise.all([
    db.from("group_members").select("lessons_left, groups(name)").eq("contact_id", contactId),
    db.from("attendance").select("lesson_date, present").eq("contact_id", contactId).order("lesson_date", { ascending: false }).limit(8),
    db.from("payments").select("amount_kzt, paid_at").eq("contact_id", contactId).order("paid_at", { ascending: false }).limit(3),
  ]);
  return {
    groups: (members.data ?? []).map((m: { lessons_left: number; groups: { name: string } | { name: string }[] | null }) => ({
      group: (Array.isArray(m.groups) ? m.groups[0]?.name : m.groups?.name) ?? "?",
      lessons_left: m.lessons_left,
    })),
    attendance: (attendance.data ?? []).map((a: { lesson_date: string; present: boolean }) => ({ date: a.lesson_date, present: a.present })),
    payments: (payments.data ?? []).map((p: { amount_kzt: number; paid_at: string }) => ({ amount_kzt: p.amount_kzt, paid_at: p.paid_at })),
  };
}
