import "server-only";
import { createHash } from "node:crypto";
import type { createClient } from "@/lib/supabase/server";
import { aiMode, effectiveModel } from "./client";

export type Db = Awaited<ReturnType<typeof createClient>>;
export type InsightKind = "reply" | "extract" | "lead" | "summary" | "nlq" | "weekly";

/** Bump when a prompt changes: old cached rows stop matching. */
export const PROMPT_VERSION = "v1";
export const HOURLY_LIMIT = 60;

export type AiErrorCode = "aiUnavailable" | "rateLimited" | "notFound" | "forbidden" | "validation";
export class AiError extends Error {
  constructor(public code: AiErrorCode) {
    super(code);
  }
}

export type InsightResult<T> = {
  output: T;
  status: "ok" | "fallback";
  model: string;
  createdAt: string;
  cached: boolean;
};

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** input_hash = sha256(model + promptVersion + the inputs that define "same question"), e.g. last message id. */
export function insightHash(model: string, parts: (string | null | undefined)[]): string {
  return sha256([model, PROMPT_VERSION, ...parts.map((p) => p ?? "")].join("\u0001"));
}

type Ref = { kind: InsightKind; conversationId?: string | null; contactId?: string | null };

/** Latest successful cached row for these inputs. In cache_only mode both live and mock rows are acceptable. */
export async function findCached<T>(db: Db, ref: Ref, model: string, parts: (string | null | undefined)[]): Promise<InsightResult<T> | null> {
  const hashes = [insightHash(effectiveModel(model), parts)];
  if (aiMode() === "cache_only") hashes.push(insightHash(model, parts), insightHash("mock", parts));
  const { data } = await db
    .from("ai_insights")
    .select("output, model, created_at")
    .eq("kind", ref.kind)
    .eq("status", "ok")
    .in("input_hash", hashes)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return { output: data.output as T, status: "ok", model: data.model ?? "", createdAt: data.created_at, cached: true };
}

/** Rate limit: max 60 AI calls per organisation per hour (RLS scopes the count to the user's org). Mock mode is free. */
export async function assertQuota(db: Db) {
  if (aiMode() !== "live") return;
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db.from("ai_insights").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= HOURLY_LIMIT) throw new AiError("rateLimited");
}

export async function storeInsight(
  db: Db,
  ref: Ref,
  row: { model: string; parts: (string | null | undefined)[]; hashModel?: string; output: unknown; status: "ok" | "error" | "fallback" },
): Promise<string> {
  const createdAt = new Date().toISOString();
  const { error } = await db.from("ai_insights").insert({
    kind: ref.kind,
    conversation_id: ref.conversationId ?? null,
    contact_id: ref.contactId ?? null,
    input_hash: insightHash(row.hashModel ?? effectiveModel(row.model), row.parts),
    model: row.status === "fallback" ? "heuristic" : effectiveModel(row.model),
    output: row.output as object,
    status: row.status,
    created_at: createdAt,
  });
  if (error) console.warn("[ai] could not cache insight:", error.message);
  return createdAt;
}

/**
 * Generic flow for every non-streaming feature:
 *   cache hit -> return it | cache_only -> error | quota check -> produce() -> store.
 * If produce() throws and a `fallback` is given, the heuristic result is stored with status "fallback".
 */
export async function withInsight<T>(a: {
  db: Db;
  ref: Ref;
  model: string;
  parts: (string | null | undefined)[];
  force?: boolean;
  produce: () => Promise<T>;
  fallback?: () => T;
}): Promise<InsightResult<T>> {
  if (!a.force) {
    const hit = await findCached<T>(a.db, a.ref, a.model, a.parts);
    if (hit) return hit;
  }
  if (aiMode() === "cache_only") throw new AiError("aiUnavailable");
  await assertQuota(a.db);

  try {
    const output = await a.produce();
    const createdAt = await storeInsight(a.db, a.ref, { model: a.model, parts: a.parts, output, status: "ok" });
    return { output, status: "ok", model: effectiveModel(a.model), createdAt, cached: false };
  } catch (e) {
    console.warn("[ai] call failed:", (e as Error).message);
    if (!a.fallback) {
      await storeInsight(a.db, a.ref, { model: a.model, parts: a.parts, output: { error: (e as Error).message }, status: "error" });
      throw new AiError("aiUnavailable");
    }
    const output = a.fallback();
    const createdAt = await storeInsight(a.db, a.ref, { model: a.model, parts: a.parts, output, status: "fallback" });
    return { output, status: "fallback", model: "heuristic", createdAt, cached: false };
  }
}
