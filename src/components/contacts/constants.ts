export const SOURCES = ["telegram", "instagram", "website", "walk_in", "referral", "phone", "other"] as const;
export const STATUSES = ["lead", "student", "parent", "former"] as const;
export const PRIORITIES = ["low", "medium", "high"] as const;

export type Source = (typeof SOURCES)[number];
export type Status = (typeof STATUSES)[number];

/** Tag colour key (stored in tags.color) -> Tailwind classes. Full class names so Tailwind can see them. */
export const TAG_COLORS: Record<string, string> = {
  gray: "bg-gray-100 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300",
  red: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300",
  orange: "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  green: "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300",
  teal: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  pink: "bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300",
};
export const TAG_COLOR_KEYS = Object.keys(TAG_COLORS);

export const STATUS_STYLES: Record<Status, string> = {
  lead: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
  student: "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300",
  parent: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  former: "bg-gray-100 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300",
};

/** Shapes passed from server pages to client components. */
export type TagRow = { id: string; name: string; color: string };
export type OwnerRow = { id: string; full_name: string };

export type ContactRow = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  source: Source;
  status: Status;
  telegram_username: string | null;
  birth_date: string | null;
  notes: string | null;
  owner_id: string | null;
  created_at: string;
  owner: { full_name: string } | null;
  tags: TagRow[];
};
