import "server-only";
import { createClient } from "@/lib/supabase/server";
import { SOURCES, STATUSES, type ContactRow, type TagRow } from "@/components/contacts/constants";

export const PAGE_SIZE = 25;
export const EXPORT_LIMIT = 5000;

export type ContactFilters = {
  q: string;
  status: string;
  source: string;
  owner: string;
  tag: string;
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Read filters from URLSearchParams / searchParams; unknown values are dropped. */
export function parseFilters(get: (key: string) => string | undefined): ContactFilters {
  const pick = (key: string, allowed?: readonly string[]) => {
    const v = (get(key) ?? "").trim();
    return allowed && !allowed.includes(v) ? "" : v;
  };
  return {
    q: pick("q"),
    status: pick("status", STATUSES),
    source: pick("source", SOURCES),
    owner: pick("owner"),
    tag: pick("tag"),
  };
}

const SELECT =
  "id, full_name, phone, email, source, status, telegram_username, birth_date, notes, owner_id, created_at, " +
  "owner:profiles(full_name), contact_tags(tag:tags(id, name, color))";

type RawContact = Omit<ContactRow, "tags"> & { contact_tags: { tag: TagRow | null }[] };

/**
 * Filtered, paginated contacts (RLS already limits a manager to their own rows).
 * `range` = [from, to]; omit it to get up to EXPORT_LIMIT rows (CSV export).
 */
export async function fetchContacts(supabase: Supabase, f: ContactFilters, range?: [number, number]) {
  // Tag filter: first find the contact ids that carry the tag.
  let tagIds: string[] | null = null;
  if (f.tag) {
    const { data } = await supabase.from("contact_tags").select("contact_id").eq("tag_id", f.tag);
    tagIds = (data ?? []).map((r: { contact_id: string }) => r.contact_id);
    if (tagIds.length === 0) return { rows: [] as ContactRow[], total: 0 };
  }

  let query = supabase.from("contacts").select(SELECT, { count: "exact" }).order("created_at", { ascending: false });

  if (f.q) {
    // strip characters that have a meaning inside a PostgREST .or() filter
    const term = f.q.replace(/[,()%*\\]/g, " ").trim();
    if (term) query = query.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%`);
  }
  if (f.status) query = query.eq("status", f.status);
  if (f.source) query = query.eq("source", f.source);
  if (f.owner) query = query.eq("owner_id", f.owner);
  if (tagIds) query = query.in("id", tagIds);
  query = range ? query.range(range[0], range[1]) : query.limit(EXPORT_LIMIT);

  const { data, count, error } = await query;
  if (error) throw error;

  const rows = ((data ?? []) as unknown as RawContact[]).map(({ contact_tags, ...c }) => ({
    ...c,
    tags: contact_tags.map((ct) => ct.tag).filter((t): t is TagRow => t !== null),
  }));
  return { rows, total: count ?? rows.length };
}
