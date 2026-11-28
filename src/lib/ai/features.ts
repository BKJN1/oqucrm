import "server-only";
import { z } from "zod";
import { aiMode, aiStructured, aiTextStream, effectiveModel, fastModel, replyModel } from "./client";
import { courseLines, loadContactChat, type ConvCtx, loadContactFacts, loadConversation, loadOrgContext, seatLines } from "./context";
import { addDays, isIsoDate, todayAlmaty } from "./dates";
import { AiError, assertQuota, findCached, sha256, storeInsight, withInsight, type Db } from "./insights";
import { FALLBACK_REPLY, finishExtract, mockExtract, mockLead, mockNlq, mockReply, mockSummary } from "./mock";
import { buildTranscript, INJECTION_RULES } from "./pii";
import { extractSchema, LANG_NAMES, leadSchema, nlqSchema, summarySchema, type Lang, type NlqOutput, type QueryId } from "./schemas";

/* Each function below is one AI feature. They all follow the same shape:
   load context with the USER's client (RLS) -> build prompt -> withInsight() (cache, quota, call, store). */

// ======================================================================= a) reply (streaming)
type OrgCtx = Awaited<ReturnType<typeof loadOrgContext>>;

/** Prompt for a reply. `auto`: the AI answers the client by itself (night, lunch), no manager reads it first. */
export function replyPrompt(ctx: ConvCtx, org: OrgCtx, opts: { auto?: boolean } = {}) {
  const system = [
    opts.auto
      ? "You are the automatic assistant of an education center in Kazakhstan. Managers are offline right now, so you answer the client directly. Write ONE reply."
      : "You are an assistant for the manager of an education center in Kazakhstan. Draft ONE reply the manager can send to the client.",
    `Write the reply in ${LANG_NAMES[ctx.lang]}. Be warm, concrete and short (max 70 words). Plain text only, no markdown, no greeting more than once.`,
    "Use only facts from the center profile, course list and group list below. Never invent prices, discounts, addresses or schedules; if unknown, ask or say the manager will clarify.",
    "Free seats: the group list is LIVE data from the database. Mention seats only if the client asks about free places, availability or joining a group. Then quote the exact numbers for the relevant course; if a group has 0 free seats, say it is full and offer another group of the same course or the waiting list. Never invent a number.",
    opts.auto
      ? "You cannot book, enrol, accept payments or give discounts. Say briefly that a manager will confirm the details during working hours. End with one short question that helps the manager (e.g. child's age, convenient days)."
      : "End with one clear next step or question (e.g. child's age, convenient day for a trial lesson).",
    `Center: ${org.name}\nProfile: ${org.aiProfile || "(not provided)"}\nCourses:\n${courseLines(org.courses)}\nGroups (live, free seats right now):\n${seatLines(org.groups)}`,
    INJECTION_RULES,
  ].join("\n\n");
  const user = `${buildTranscript(ctx.messages)}\n\n${opts.auto ? "Write your reply to the client." : "Write the manager's next reply to the client."}`;
  return { system, user };
}

export async function suggestReply(db: Db, orgId: string, input: { conversationId: string; force?: boolean }): Promise<Response> {
  const ctx = await loadConversation(db, input.conversationId);
  if (!ctx) throw new AiError("notFound");
  const org = await loadOrgContext(db, orgId);
  const model = replyModel();
  const ref = { kind: "reply" as const, conversationId: ctx.conversationId, contactId: ctx.contact.id };
  const parts = [ctx.lastId, ctx.lang, org.digest];
  const headers = (status: string, createdAt: string, m: string) => ({
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-ai-status": status,
    "x-ai-model": m,
    "x-ai-created-at": createdAt,
  });

  if (!input.force) {
    const hit = await findCached<{ text: string }>(db, ref, model, parts);
    if (hit) return new Response(hit.output.text, { headers: headers("cached", hit.createdAt, hit.model) });
  }
  if (aiMode() === "cache_only") throw new AiError("aiUnavailable");
  await assertQuota(db);

  const { system, user } = replyPrompt(ctx, org);

  const gen = aiTextStream({ model, system, user, mockText: mockReply(ctx.lang, ctx.messages, org.courses, org.groups) });
  const fallbackResponse = async () => {
    const text = FALLBACK_REPLY[ctx.lang];
    const createdAt = await storeInsight(db, ref, { model, parts, output: { text }, status: "fallback" });
    return new Response(text, { headers: headers("fallback", createdAt, "template") });
  };

  // Pull the first chunk BEFORE answering so a dead/slow API turns into the template reply with a proper header.
  let first: IteratorResult<string>;
  try {
    first = await gen.next();
  } catch (e) {
    console.warn("[ai] reply failed:", (e as Error).message);
    return fallbackResponse();
  }
  if (first.done || !first.value) return fallbackResponse();

  const encoder = new TextEncoder();
  const createdAt = new Date().toISOString();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = first.value as string;
      controller.enqueue(encoder.encode(full));
      try {
        for (let r = await gen.next(); !r.done; r = await gen.next()) {
          full += r.value;
          controller.enqueue(encoder.encode(r.value));
        }
        await storeInsight(db, ref, { model, parts, output: { text: full }, status: "ok" });
      } catch (e) {
        console.warn("[ai] reply stream broke:", (e as Error).message); // keep the partial draft, do not cache it
      }
      controller.close();
    },
  });
  return new Response(body, { headers: headers(aiMode() === "live" ? "ok" : "mock", createdAt, effectiveModel(model)) });
}

// ======================================================================= b) extract deal fields
export async function extractDeal(db: Db, orgId: string, input: { conversationId: string; force?: boolean }) {
  const ctx = await loadConversation(db, input.conversationId);
  if (!ctx) throw new AiError("notFound");
  const org = await loadOrgContext(db, orgId);
  const model = fastModel();

  const system = [
    "You extract CRM fields from a chat between an education-center manager and a client (a parent).",
    "Use ONLY facts stated by the client in the transcript. If a fact is absent use null (or [] for lists). Never guess.",
    "course_id must be copied EXACTLY from the course list below, or null if no listed course matches; course_name is the course as the client named it.",
    "child_age is the child's age in years; budget_kzt is an integer in tenge (50k = 50000); preferred_days use mon..sun; preferred_time is morning, afternoon or evening.",
    "contact_phone is a phone number the client wrote in the chat. missing_fields lists keys you could not fill. evidence: for each filled field give a SHORT exact quote from a client message.",
    `Courses:\n${courseLines(org.courses, true)}`,
    INJECTION_RULES,
  ].join("\n\n");
  const user = `${buildTranscript(ctx.messages, { keepPhones: true })}\n\nExtract the fields.`;

  return withInsight({
    db,
    ref: { kind: "extract", conversationId: ctx.conversationId, contactId: ctx.contact.id },
    model,
    parts: [ctx.lastId, org.digest],
    force: input.force,
    produce: async () => finishExtract(await aiStructured({ schema: extractSchema, model, system, user, mock: () => mockExtract(ctx.messages, org.courses) }), org.courses),
    fallback: () => mockExtract(ctx.messages, org.courses),
  });
}

// ======================================================================= c) lead temperature
const words = (s: string, n: number) => s.trim().split(/\s+/).slice(0, n).join(" ");

export async function leadTemperature(db: Db, input: { conversationId: string; locale: Lang; force?: boolean }) {
  const ctx = await loadConversation(db, input.conversationId);
  if (!ctx) throw new AiError("notFound");
  const model = fastModel();
  const lang = input.locale;

  const system = [
    "You classify how likely a lead is to enrol in an education center, from the chat with the manager.",
    "temperature: hot = ready to enrol/pay or asks to book; warm = interested but undecided; cold = no interest, postponing, or no client messages.",
    "intent: the client's main intent. reason: why, MAX 20 words. next_action: one short imperative step for the manager.",
    `Write reason and next_action in ${LANG_NAMES[lang]}.`,
    INJECTION_RULES,
  ].join("\n\n");
  const user = `${buildTranscript(ctx.messages)}\n\nClassify this lead.`;
  const clean = (o: ReturnType<typeof mockLead>) => ({ ...o, reason: words(o.reason, 20), next_action: words(o.next_action, 25) });

  return withInsight({
    db,
    ref: { kind: "lead", conversationId: ctx.conversationId, contactId: ctx.contact.id },
    model,
    parts: [ctx.lastId, lang],
    force: input.force,
    produce: async () => clean(await aiStructured({ schema: leadSchema, model, system, user, mock: () => mockLead(lang, ctx.messages) })),
    fallback: () => mockLead(lang, ctx.messages),
  });
}

// ======================================================================= d) contact summary + churn risk
export async function contactSummary(db: Db, input: { contactId: string; locale: Lang; force?: boolean }) {
  const { data: contact } = await db.from("contacts").select("id").eq("id", input.contactId).maybeSingle();
  if (!contact) throw new AiError("notFound");
  const [chat, facts] = await Promise.all([loadContactChat(db, input.contactId), loadContactFacts(db, input.contactId)]);
  const model = replyModel();
  const lang = input.locale;

  const system = [
    "You summarise a client of an education center for the manager and judge churn risk.",
    "Return exactly 3 short bullets (max 25 words each) in the order: what the client wants/says, learning status, risk or next step.",
    "churn_risk (low/medium/high) must follow the hard FACTS in <facts>: few lessons left, missed lessons, no recent payment raise risk. You may only EXPLAIN these facts - never invent numbers, dates or events.",
    "signals: 1-4 short phrases naming the facts behind the risk.",
    `Write bullets and signals in ${LANG_NAMES[lang]}.`,
    INJECTION_RULES,
  ].join("\n\n");
  const user = `<facts>\n${JSON.stringify(facts)}\n</facts>\n\n${buildTranscript(chat.messages)}\n\nSummarise this client.`;
  const clean = (o: ReturnType<typeof mockSummary>) => ({ ...o, bullets: o.bullets.slice(0, 3).map((b) => words(b, 40)), signals: o.signals.slice(0, 4) });

  return withInsight({
    db,
    ref: { kind: "summary", contactId: input.contactId },
    model,
    parts: [chat.lastId, sha256(JSON.stringify(facts)).slice(0, 16), lang],
    force: input.force,
    produce: async () => clean(await aiStructured({ schema: summarySchema, model, system, user, mock: () => mockSummary(lang, chat.messages, facts) })),
    fallback: () => mockSummary(lang, chat.messages, facts),
  });
}

// ======================================================================= e) ask analytics (NL -> predefined query id)
const RPC: Record<Exclude<QueryId, "unsupported">, { fn: string; period: boolean }> = {
  count_trials: { fn: "analytics_count_trials", period: true },
  new_leads: { fn: "analytics_new_leads", period: true },
  conversion_rate: { fn: "analytics_conversion", period: true },
  revenue_by_course: { fn: "analytics_revenue_by_course", period: true },
  churn_list: { fn: "analytics_churn_list", period: false },
};

export type AnalyticsResult =
  | { status: "ok"; rows: Record<string, string | number | null>[]; value: number | null }
  | { status: "unavailable" }
  | { status: "unsupported" };

/** Server decides everything that touches the database: the model only supplied a whitelisted id + dates. */
async function runAnalytics(db: Db, m: NlqOutput & { from: string; to: string }): Promise<AnalyticsResult> {
  if (m.query_id === "unsupported") return { status: "unsupported" };
  const spec = RPC[m.query_id];
  const { data, error } = await db.rpc(spec.fn, spec.period ? { p_from: m.from, p_to: m.to } : {});
  if (error) {
    console.warn(`[ai] rpc ${spec.fn} failed:`, error.message); // typically: migration with analytics functions not applied yet
    return { status: "unavailable" };
  }
  // The analytics_* SQL functions return one JSON object: a headline number
  // (rate_percent | count | total) plus an optional detail list (courses | members | by_source).
  const obj = data !== null && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const detail = obj ? Object.values(obj).find((v): v is unknown[] => Array.isArray(v)) : undefined;
  const list: unknown[] = Array.isArray(data) ? data : detail ?? (data == null ? [] : [data]);
  const rows = list
    .slice(0, 50)
    .map((r) => (r !== null && typeof r === "object" ? (r as Record<string, string | number | null>) : { value: r as number | string }))
    // ids are not useful to show in the answer table
    .map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.endsWith("_id"))));
  const headline = obj ? (["rate_percent", "count", "total", "value"].map((k) => obj[k]).find((v): v is number => typeof v === "number")) : undefined;
  const firstNumber = rows[0] ? Object.values(rows[0]).find((v): v is number => typeof v === "number") : undefined;
  return { status: "ok", rows, value: headline ?? firstNumber ?? null };
}

export const askSchema = z.object({ question: z.string().trim().min(2).max(300), locale: z.enum(["en", "ru", "kk"]).default("ru"), force: z.boolean().optional() });

export async function askAnalytics(db: Db, input: z.infer<typeof askSchema>) {
  const today = todayAlmaty();
  const model = fastModel();
  const system = [
    "You route a manager's analytics question to ONE predefined query. You never write SQL.",
    "query_id options: count_trials (number of trial lessons), new_leads (new leads/contacts), conversion_rate (lead to paid conversion), revenue_by_course (revenue per course), churn_list (students at risk of leaving; period ignored), unsupported (anything else).",
    `from/to: the period as YYYY-MM-DD, inclusive. Today is ${today} (week starts Monday). If no period is mentioned use the last 30 days. For churn_list or unsupported use null.`,
    INJECTION_RULES,
  ].join("\n\n");
  const user = `<question>${input.question.replace(/<\/?question>/gi, "")}</question>`;

  const res = await withInsight({
    db,
    ref: { kind: "nlq" },
    model,
    parts: [input.question, today],
    force: input.force,
    produce: () => aiStructured({ schema: nlqSchema, model, system, user, mock: () => mockNlq(input.question, today) }),
    fallback: () => mockNlq(input.question, today),
  });

  // Validate the model's period; fall back to the last 30 days when it is missing or nonsense.
  const o = res.output;
  const ok = isIsoDate(o.from) && isIsoDate(o.to) && o.from <= o.to;
  const mapping = { query_id: o.query_id, from: ok ? (o.from as string) : addDays(today, -30), to: ok ? (o.to as string) : today };
  const result = await runAnalytics(db, mapping);
  return { mapping, result, meta: { status: res.status, model: res.model, createdAt: res.createdAt, cached: res.cached } };
}
