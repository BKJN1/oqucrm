// Shared types and tiny helpers for the deals + tasks slices.

export type StageRow = {
  id: string;
  code: string | null;
  name: string;
  position: number;
  color: string;
  is_won: boolean;
  is_lost: boolean;
};

export type DealRow = {
  id: string;
  contact_id: string;
  course_id: string | null;
  stage_id: string;
  owner_id: string | null;
  title: string;
  amount_kzt: number;
  trial_at: string | null;
  position: number;
  lost_reason: string | null;
  closed_at: string | null;
  created_at: string;
  stage_changed_at: string;
  contact: { id: string; full_name: string } | null;
  course: { id: string; name: string } | null;
  owner: { id: string; full_name: string } | null;
};

/** Select-friendly option. */
export type Option = { value: string; label: string };
export type CourseOption = Option & { price: number };

/** The query string used by pages to load deals with their related names. */
export const DEAL_SELECT =
  "id, contact_id, course_id, stage_id, owner_id, title, amount_kzt, trial_at, position, lost_reason, closed_at, created_at, stage_changed_at, " +
  "contact:contacts(id, full_name), course:courses(id, name), owner:profiles!owner_id(id, full_name)";

// Full class names so Tailwind can see them at build time.
const DOT: Record<string, string> = {
  slate: "bg-slate-500",
  gray: "bg-gray-500",
  red: "bg-red-500",
  orange: "bg-orange-500",
  amber: "bg-amber-500",
  yellow: "bg-yellow-500",
  lime: "bg-lime-500",
  green: "bg-green-500",
  emerald: "bg-emerald-500",
  teal: "bg-teal-500",
  cyan: "bg-cyan-500",
  sky: "bg-sky-500",
  blue: "bg-blue-500",
  indigo: "bg-indigo-500",
  violet: "bg-violet-500",
  purple: "bg-purple-500",
  pink: "bg-pink-500",
  rose: "bg-rose-500",
};
export const stageDotClass = (color: string) => DOT[color] ?? DOT.slate;

export function initials(name: string | null | undefined) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** ISO string -> value for <input type="datetime-local"> in the browser's zone. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** <input type="datetime-local"> value -> ISO string (or null when empty). */
export function fromLocalInput(value: string) {
  return value ? new Date(value).toISOString() : null;
}

export function daysSince(iso: string, nowMs: number) {
  return Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 86_400_000));
}
