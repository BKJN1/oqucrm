import "server-only";
import { z } from "zod";
import { ForbiddenError } from "@/lib/auth";

/**
 * Uniform result for every server action. UI shows `error` via the `errors` i18n namespace:
 * t(`errors.${result.error}`) — so error codes must exist in messages/<locale>/errors.json.
 */
export type ActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/** Wrap action bodies: maps zod / forbidden / postgres errors to translatable codes. */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (e) {
    if (e instanceof z.ZodError) {
      return { ok: false, error: "validation", fieldErrors: z.flattenError(e).fieldErrors as Record<string, string[]> };
    }
    if (e instanceof ForbiddenError) return { ok: false, error: "forbidden" };
    const code = (e as { code?: string })?.code;
    if (code === "42501") return { ok: false, error: "forbidden" };
    if (code === "23505") return { ok: false, error: "duplicate" };
    if (code === "23503") return { ok: false, error: "inUse" };
    // Re-throw Next.js redirect/notFound control-flow errors.
    if ((e as { digest?: string })?.digest?.startsWith?.("NEXT_")) throw e;
    console.error("[action]", e);
    return { ok: false, error: "unknown" };
  }
}

/**
 * Throw Supabase errors so runAction can map them. Returns non-null data
 * (for queries with .select()/.single(); for plain insert/update/delete just ignore the result).
 */
export function must<R extends { data: unknown; error: { code?: string; message: string } | null }>(
  res: R,
): NonNullable<R["data"]> {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
  return res.data as NonNullable<R["data"]>;
}
