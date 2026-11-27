// Colour names stored in the DB (tags.color, pipeline_stages.color) -> static Tailwind classes.
// Classes are written out in full so Tailwind can see them at build time.
export const COLOR_NAMES = [
  "slate", "red", "orange", "amber", "green", "teal", "blue", "indigo", "violet", "pink",
] as const;

const DOT: Record<string, string> = {
  slate: "bg-slate-500", red: "bg-red-500", orange: "bg-orange-500", amber: "bg-amber-500",
  green: "bg-green-500", teal: "bg-teal-500", blue: "bg-blue-500", indigo: "bg-indigo-500",
  violet: "bg-violet-500", pink: "bg-pink-500",
};

const BADGE: Record<string, string> = {
  slate: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  red: "bg-red-500/15 text-red-700 dark:text-red-300",
  orange: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  green: "bg-green-500/15 text-green-700 dark:text-green-300",
  teal: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  indigo: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  pink: "bg-pink-500/15 text-pink-700 dark:text-pink-300",
};

export const dotClass = (c: string) => DOT[c] ?? DOT.slate;
export const badgeClass = (c: string) => BADGE[c] ?? BADGE.slate;
