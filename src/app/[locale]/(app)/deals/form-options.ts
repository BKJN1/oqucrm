import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CourseOption, Option } from "@/components/deals/types";

/** Contacts, courses and (for head/admin) owners that feed the deal form selects. RLS limits what each user sees. */
export async function loadFormOptions(withOwners: boolean) {
  const supabase = await createClient();
  const [contactsRes, coursesRes, ownersRes] = await Promise.all([
    supabase.from("contacts").select("id, full_name, phone").order("full_name").limit(1000),
    supabase.from("courses").select("id, name, price_kzt").eq("is_active", true).order("name"),
    withOwners
      ? supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name")
      : Promise.resolve({ data: null }),
  ]);

  const contacts: Option[] = (contactsRes.data ?? []).map((c) => ({
    value: c.id as string,
    label: c.phone ? `${c.full_name} · ${c.phone}` : (c.full_name as string),
  }));
  const courses: CourseOption[] = (coursesRes.data ?? []).map((c) => ({
    value: c.id as string,
    label: c.name as string,
    price: c.price_kzt as number,
  }));
  const owners: Option[] | null = ownersRes.data
    ? ownersRes.data.map((p) => ({ value: p.id as string, label: p.full_name as string }))
    : null;
  return { contacts, courses, owners };
}

/** "Now" for server-rendered pages (kept in a helper so pages stay free of impure calls during render). */
export const serverNow = () => Date.now();
