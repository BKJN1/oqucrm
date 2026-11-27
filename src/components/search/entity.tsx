import { BookOpenIcon, BriefcaseIcon, UserIcon, UsersIcon, type LucideIcon } from "lucide-react";

/** One row returned by the `search_all` SQL function (see core migration). */
export type SearchResult = {
  entity: "contact" | "deal" | "course" | "group";
  id: string;
  title: string;
  subtitle: string | null;
  score: number;
};

/** Order of groups in the UI. */
export const ENTITY_TYPES = ["contact", "deal", "course", "group"] as const;

export const ENTITY_ICON: Record<SearchResult["entity"], LucideIcon> = {
  contact: UserIcon,
  deal: BriefcaseIcon,
  course: BookOpenIcon,
  group: UsersIcon,
};

/** Where Enter / click goes for each entity type. */
export function resultHref(r: Pick<SearchResult, "entity" | "id">): string {
  const base = { contact: "/contacts", deal: "/deals", course: "/courses", group: "/groups" }[r.entity];
  return `${base}/${r.id}`;
}

/** Wraps the part of `text` that matches `query` in <mark> (case-insensitive, plain-text match). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-primary/15 px-0.5 text-foreground">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}
