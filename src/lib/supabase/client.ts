"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Browser Supabase client (RLS applies). Used for Realtime subscriptions and client-side reads. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
