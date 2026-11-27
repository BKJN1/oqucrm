import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "../csv";
import { fetchContacts, parseFilters } from "../queries";

/** GET /<locale>/contacts/export?q=&status=&source=&owner=&tag= -> CSV of the same filtered list the user sees. */
export async function GET(request: Request) {
  await requireUser();
  const params = new URL(request.url).searchParams;
  const filters = parseFilters((key) => params.get(key) ?? undefined);

  const supabase = await createClient();
  const { rows } = await fetchContacts(supabase, filters);

  // first five columns match the import format
  const csv = toCsv(
    ["full_name", "phone", "email", "source", "status", "telegram_username", "birth_date", "tags", "owner", "created_at"],
    rows.map((c) => [
      c.full_name,
      c.phone,
      c.email,
      c.source,
      c.status,
      c.telegram_username,
      c.birth_date,
      c.tags.map((t) => t.name).join("; "),
      c.owner?.full_name,
      c.created_at,
    ]),
  );

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
