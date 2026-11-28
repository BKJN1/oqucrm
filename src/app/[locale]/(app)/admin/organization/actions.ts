"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const orgSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
  defaultLocale: z.enum(["en", "ru", "kk"]),
  telegramBotUsername: z.string().trim().max(64).optional().default(""),
  aiProfile: z.string().trim().max(5000).optional().default(""),
  paymentDetails: z.string().trim().max(500).optional().default(""),
});

/** Update the admin's own organization (RLS policy org_update: admins of that org only). */
export async function updateOrganization(input: z.input<typeof orgSchema>) {
  return runAction(async () => {
    const admin = await requireRole(["admin"], { mode: "throw" });
    const v = orgSchema.parse(input);
    const supabase = await createClient();
    must(
      await supabase
        .from("organizations")
        .update({
          name: v.name,
          slug: v.slug,
          default_locale: v.defaultLocale,
          telegram_bot_username: v.telegramBotUsername.replace(/^@/, "") || null,
          ai_profile: v.aiProfile || null,
          payment_details: v.paymentDetails || null,
        })
        .eq("id", admin.orgId)
        .select("id")
        .single(),
    );
    revalidatePath("/admin/organization");
    revalidatePath("/admin");
  });
}
