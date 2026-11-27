"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { runAction, must, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
});

/** Update the signed-in user's own name and phone (RLS policy profiles_update_self). */
export async function updateProfile(input: { fullName: string; phone?: string }): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = profileSchema.parse(input);
    const supabase = await createClient();
    must(
      await supabase
        .from("profiles")
        .update({ full_name: data.fullName, phone: data.phone || null })
        .eq("id", user.id),
    );
    revalidatePath("/", "layout");
  });
}

const localeSchema = z.enum(["en", "ru", "kk"]);

/** Save the preferred UI language into profiles.locale. The client then switches the URL locale. */
export async function updateLocale(locale: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const value = localeSchema.parse(locale);
    const supabase = await createClient();
    must(await supabase.from("profiles").update({ locale: value }).eq("id", user.id));
  });
}
