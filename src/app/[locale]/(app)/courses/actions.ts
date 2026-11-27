"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const courseSchema = z.object({
  name: z.string().trim().min(2),
  level: z.string().trim().max(60).optional().transform((v) => v || null),
  description: z.string().trim().max(2000).optional().transform((v) => v || null),
  price_kzt: z.coerce.number().int().min(0).max(100_000_000),
  lessons_per_month: z.coerce.number().int().min(0).max(100),
  is_active: z.boolean().default(true),
});

export type CourseInput = z.input<typeof courseSchema>;

function refresh() {
  revalidatePath("/[locale]/courses", "layout");
  revalidatePath("/[locale]/groups", "layout");
}

/** Admin only (RLS `courses_write` enforces it as well). */
export async function createCourse(input: CourseInput) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const values = courseSchema.parse(input);
    const supabase = await createClient();
    const row = must(await supabase.from("courses").insert(values).select("id").single());
    refresh();
    return { id: row!.id as string };
  });
}

export async function updateCourse(id: string, input: CourseInput) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const values = courseSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("courses").update(values).eq("id", z.uuid().parse(id)));
    refresh();
  });
}

/** Archive / restore: flips `is_active`. */
export async function toggleCourseActive(id: string, isActive: boolean) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const supabase = await createClient();
    must(await supabase.from("courses").update({ is_active: isActive }).eq("id", z.uuid().parse(id)));
    refresh();
  });
}

/** Deleting a course cascades to its groups (FK on delete cascade). */
export async function deleteCourse(id: string) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const supabase = await createClient();
    must(await supabase.from("courses").delete().eq("id", z.uuid().parse(id)));
    refresh();
  });
}
