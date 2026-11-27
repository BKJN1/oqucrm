import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayEndIso, dayStartIso, isIsoDate } from "./dates";

export type PaymentFilters = { from?: string; to?: string; method?: string; group?: string };

const METHODS = ["cash", "card", "kaspi", "transfer"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Validates the URL query so only known values reach the database query. */
export function parseFilters(sp: Raw): PaymentFilters {
  const from = first(sp.from);
  const to = first(sp.to);
  const method = first(sp.method);
  const group = first(sp.group);
  return {
    from: isIsoDate(from) ? from : undefined,
    to: isIsoDate(to) ? to : undefined,
    method: method && METHODS.includes(method) ? method : undefined,
    group: group && UUID.test(group) ? group : undefined,
  };
}

export const PAYMENT_SELECT =
  "id, paid_at, amount_kzt, method, lessons_added, note, contact_id, group_id, contacts(full_name), groups(name), profiles(full_name)";

/** Payments query with the current filters applied (RLS still limits rows to the user's org). */
export function filteredPayments(supabase: SupabaseClient, filters: PaymentFilters, select: string = PAYMENT_SELECT) {
  let q = supabase.from("payments").select(select).order("paid_at", { ascending: false });
  if (filters.from) q = q.gte("paid_at", dayStartIso(filters.from));
  if (filters.to) q = q.lte("paid_at", dayEndIso(filters.to));
  if (filters.method) q = q.eq("method", filters.method);
  if (filters.group) q = q.eq("group_id", filters.group);
  return q;
}

/** PostgREST returns embedded to-one relations as an object (or an array in some typings). */
export function embedded<T extends Record<string, unknown>>(v: unknown): T | null {
  if (Array.isArray(v)) return (v[0] as T) ?? null;
  return (v as T) ?? null;
}
