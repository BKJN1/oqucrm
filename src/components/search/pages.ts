import { NAV_ITEMS, type NavItem } from "@/components/shell/nav-items";

export type PageMatch = { href: string; key: string; label: string; icon: NavItem["icon"] };

/**
 * Client-side match of a query against translated section names and synonyms.
 * `labels` = nav.json, `synonyms` = search.json "pageSynonyms" (space-separated words per section key).
 * Role-gated sections (admin) are skipped.
 */
export function matchPages(
  query: string,
  labels: (key: string) => string,
  synonyms: (key: string) => string | null,
): PageMatch[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const out: PageMatch[] = [];
  for (const item of NAV_ITEMS) {
    if (item.roles) continue;
    const label = labels(item.key);
    const words = [label, ...(synonyms(item.key)?.split(/\s+/) ?? [])].map((w) => w.toLowerCase());
    // prefix match in either direction so "лид" and "лиды" both hit
    if (words.some((w) => w.startsWith(q) || (w.length >= 3 && q.startsWith(w)))) {
      out.push({ href: item.href, key: item.key, label, icon: item.icon });
    }
  }
  return out;
}
