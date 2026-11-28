import type { DealRow, StageRow } from "./types";

/** "manual" = the order managers set by dragging cards on the board (the `position` field). */
export type SortKey = "manual" | "created" | "amount" | "trial" | "days" | "title" | "contact" | "course" | "stage";
export type SortDir = 1 | -1;
export type DealSort = { key: SortKey; dir: SortDir };

export const SORT_KEYS: SortKey[] = ["manual", "created", "amount", "trial", "days", "title", "contact", "course", "stage"];
/** Direction a key gets when first picked: newest, biggest, longest-waiting first. */
export const DEFAULT_DIR: Record<SortKey, SortDir> = {
  manual: 1, created: -1, amount: -1, trial: 1, days: -1, title: 1, contact: 1, course: 1, stage: 1,
};
export const DEFAULT_SORT: DealSort = { key: "manual", dir: 1 };

/**
 * Returns a sorted copy. "days" = days in the current stage (ascending = fewest days).
 * Deals without a value (no trial date, no course) always go to the end.
 */
export function sortDeals(list: DealRow[], sort: DealSort, stages: StageRow[]): DealRow[] {
  const stagePos = new Map(stages.map((s) => [s.id, s.position]));
  const value = (d: DealRow): string | number | null => {
    switch (sort.key) {
      case "manual": return (stagePos.get(d.stage_id) ?? 0) * 1e9 + d.position;
      case "created": return Date.parse(d.created_at);
      case "amount": return d.amount_kzt;
      case "trial": return d.trial_at ? Date.parse(d.trial_at) : null;
      case "days": return -Date.parse(d.stage_changed_at);
      case "title": return d.title.toLocaleLowerCase();
      case "contact": return d.contact?.full_name.toLocaleLowerCase() ?? null;
      case "course": return d.course?.name.toLocaleLowerCase() ?? null;
      case "stage": return stagePos.get(d.stage_id) ?? 0;
    }
  };
  return [...list].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === vb) return Date.parse(b.created_at) - Date.parse(a.created_at);
    if (va === null) return 1;
    if (vb === null) return -1;
    const cmp = typeof va === "string" && typeof vb === "string" ? va.localeCompare(vb, "ru") : va < vb ? -1 : 1;
    return cmp * sort.dir;
  });
}
