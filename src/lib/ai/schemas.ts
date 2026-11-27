import { z } from "zod";

/** Output languages the assistant can write in. */
export const LANGS = ["kk", "ru", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { kk: "Kazakh", ru: "Russian", en: "English" };

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const TIMES = ["morning", "afternoon", "evening"] as const;
export const INTENTS = ["enroll", "price_inquiry", "trial_request", "schedule_question", "complaint", "info_request", "other"] as const;
export const QUERY_IDS = ["count_trials", "new_leads", "conversion_rate", "revenue_by_course", "churn_list", "unsupported"] as const;
export type QueryId = (typeof QUERY_IDS)[number];

/** Lead temperature (feature c). */
export const leadSchema = z.object({
  temperature: z.enum(["hot", "warm", "cold"]),
  intent: z.enum(INTENTS),
  reason: z.string(),
  next_action: z.string(),
});
export type LeadOutput = z.infer<typeof leadSchema>;

/** Contact summary + churn risk (feature d). */
export const summarySchema = z.object({
  bullets: z.array(z.string()),
  churn_risk: z.enum(["low", "medium", "high"]),
  signals: z.array(z.string()),
});
export type SummaryOutput = z.infer<typeof summarySchema>;

/** Deal extraction (feature b). Every field is required (nullable) - a structured-output rule. */
export const extractSchema = z.object({
  course_id: z.string().nullable(),
  course_name: z.string().nullable(),
  child_age: z.number().int().nullable(),
  budget_kzt: z.number().int().nullable(),
  preferred_days: z.array(z.enum(DAYS)),
  preferred_time: z.enum(TIMES).nullable(),
  contact_phone: z.string().nullable(),
  missing_fields: z.array(z.string()),
  evidence: z.array(z.object({ field: z.string(), quote: z.string() })),
});
export type ExtractOutput = z.infer<typeof extractSchema>;

/** Natural-language analytics: the model only PICKS a query id and a period (feature e). */
export const nlqSchema = z.object({
  query_id: z.enum(QUERY_IDS),
  from: z.string().nullable(),
  to: z.string().nullable(),
});
export type NlqOutput = z.infer<typeof nlqSchema>;

export type CourseRef = { id: string; name: string; price_kzt: number; level?: string | null };
export type ChatMsg = { id: string; direction: "in" | "out"; body: string; created_at: string };
export type ContactFacts = {
  groups: { group: string; lessons_left: number }[];
  attendance: { date: string; present: boolean }[];
  payments: { amount_kzt: number; paid_at: string }[];
};
