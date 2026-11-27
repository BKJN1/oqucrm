import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** GET /api/search?q=...&limit=5 — wraps the `search_all` SQL function. RLS scopes results to the user. */
export async function GET(request: NextRequest) {
  // getCurrentUser (not requireUser): an API must answer 401, not redirect to a page.
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (!q) return NextResponse.json({ results: [] });
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit")) || 5, 1), 50);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_all", { q, per_type: limit });
  if (error) return NextResponse.json({ error: "unknown" }, { status: 500 });
  return NextResponse.json({ results: data ?? [] });
}
