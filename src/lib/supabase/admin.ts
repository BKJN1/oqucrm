import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Secret-key client: BYPASSES RLS. Use ONLY in:
 *  - the Telegram webhook route (no user session there),
 *  - admin-only server actions AFTER requireRole(["admin"]) (e.g. creating auth users),
 *  - scripts/seed.ts.
 * Never import from client components.
 */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
