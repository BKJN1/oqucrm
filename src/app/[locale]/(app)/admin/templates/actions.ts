"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const templateSchema = z.object({
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(2000),
  language: z.enum(["en", "ru", "kk"]),
});

function refresh() {
  revalidatePath("/admin/templates");
  revalidatePath("/inbox");
}

/** 1) Create a message template. */
export async function createTemplate(input: z.input<typeof templateSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const v = templateSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("message_templates").insert(v));
    refresh();
  });
}

/** 2) Edit a template. */
export async function updateTemplate(id: string, input: z.input<typeof templateSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    z.uuid().parse(id);
    const v = templateSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("message_templates").update(v).eq("id", id).select("id").single());
    refresh();
  });
}

/** 3) Delete a template. */
export async function deleteTemplate(id: string) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    z.uuid().parse(id);
    const supabase = await createClient();
    must(await supabase.from("message_templates").delete().eq("id", id));
    refresh();
  });
}
