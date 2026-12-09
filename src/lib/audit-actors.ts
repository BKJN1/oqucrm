import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Names of the users who made audit entries. audit_log.actor_id has no foreign key on purpose (rows must survive
 * deleting the user), so PostgREST cannot embed `profiles` and the names are fetched with a second query.
 */
export async function loadActorNames(supabase: Supabase, actorIds: (string | null)[]): Promise<Map<string, string>> {
  const ids = [...new Set(actorIds.filter((id): id is string => !!id))];
  if (ids.length === 0) return new Map();
  const { data } = await supabase.from("profiles").select("id, full_name").in("id", ids);
  return new Map((data ?? []).map((p) => [p.id as string, p.full_name as string]));
}
