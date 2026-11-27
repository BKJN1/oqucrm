import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PaymentOptions } from "./payment-dialog";

/** Loads everything the "new payment" dialog needs, through the user-scoped client (RLS applies). */
export async function loadPaymentOptions(): Promise<PaymentOptions> {
  const supabase = await createClient();
  const [{ data: contacts }, { data: groups }, { data: memberships }, { data: deals }] = await Promise.all([
    supabase.from("contacts").select("id, full_name, phone").order("full_name").limit(1000),
    supabase.from("groups").select("id, name, courses(lessons_per_month)").order("name"),
    supabase.from("group_members").select("group_id, contact_id"),
    supabase.from("deals").select("id, title, contact_id").order("created_at", { ascending: false }).limit(1000),
  ]);

  return {
    contacts: contacts ?? [],
    groups: (groups ?? []).map((g) => {
      const course = g.courses as { lessons_per_month: number } | { lessons_per_month: number }[] | null;
      const lessons = Array.isArray(course) ? course[0]?.lessons_per_month : course?.lessons_per_month;
      return { id: g.id, name: g.name, lessons_per_month: lessons ?? 0 };
    }),
    memberships: memberships ?? [],
    deals: deals ?? [],
  };
}
