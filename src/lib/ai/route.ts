import "server-only";
import { z } from "zod";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AiError, type Db } from "./insights";

/** UI language sent by the client (next-intl locale): the language the AI should write labels/explanations in. */
export const localeSchema = z.enum(["en", "ru", "kk"]).default("ru");

const STATUS: Record<string, number> = { aiUnavailable: 503, rateLimited: 429, notFound: 404, forbidden: 403, validation: 400 };

const fail = (error: string) => Response.json({ error }, { status: STATUS[error] ?? 500 });

/**
 * Shared wrapper for every /api/ai/* route: authenticate (session cookie, RLS-scoped client),
 * validate the JSON body with zod, map AiError to a translatable error code.
 */
export async function aiHandler<S extends z.ZodType>(
  req: Request,
  schema: S,
  fn: (c: { user: CurrentUser; db: Db; input: z.infer<S> }) => Promise<Response | object>,
): Promise<Response> {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("forbidden");
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("validation");
    const db = await createClient();
    const result = await fn({ user, db, input: parsed.data });
    return result instanceof Response ? result : Response.json(result);
  } catch (e) {
    if (e instanceof AiError) return fail(e.code);
    console.error("[ai route]", e);
    return fail("aiUnavailable");
  }
}
