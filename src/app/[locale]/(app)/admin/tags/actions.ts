"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const tagSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: z.string().min(1).max(20),
});

/** 1) Create a tag. Duplicate name -> unique violation -> "duplicate". */
export async function createTag(input: z.input<typeof tagSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const v = tagSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("tags").insert(v));
    revalidatePath("/admin/tags");
  });
}

/** 2) Rename / recolour a tag. */
export async function updateTag(id: string, input: z.input<typeof tagSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    z.uuid().parse(id);
    const v = tagSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("tags").update(v).eq("id", id).select("id").single());
    revalidatePath("/admin/tags");
  });
}

/** 3) Delete a tag (contact_tags rows cascade). */
export async function deleteTag(id: string) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    z.uuid().parse(id);
    const supabase = await createClient();
    must(await supabase.from("tags").delete().eq("id", id));
    revalidatePath("/admin/tags");
  });
}
