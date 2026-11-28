"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { must, runAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const windowSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    startTime: time,
    endTime: time,
  })
  .refine((v) => v.startTime !== v.endTime, { path: ["endTime"] });

const refresh = () => revalidatePath("/[locale]/admin/auto-reply", "page");
const row = (v: z.infer<typeof windowSchema>) => ({
  label: v.label,
  days: [...new Set(v.days)].sort(),
  start_time: v.startTime,
  end_time: v.endTime,
});

/** 1) Off / only inside the windows / always. */
export async function setAutoReplyMode(mode: "off" | "schedule" | "always") {
  return runAction(async () => {
    const admin = await requireRole(["admin"], { mode: "throw" });
    const m = z.enum(["off", "schedule", "always"]).parse(mode);
    const db = await createClient();
    must(await db.from("organizations").update({ auto_reply_mode: m }).eq("id", admin.orgId).select("id").single());
    refresh();
  });
}

/** 2) Add a time window (e.g. night 18:00-08:00 or lunch 13:00-14:00). */
export async function createAutoReplyWindow(input: z.input<typeof windowSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const v = windowSchema.parse(input);
    const db = await createClient();
    must(await db.from("auto_reply_windows").insert(row(v)));
    refresh();
  });
}

/** 3) Edit a window. */
export async function updateAutoReplyWindow(id: string, input: z.input<typeof windowSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const v = windowSchema.parse(input);
    const db = await createClient();
    must(await db.from("auto_reply_windows").update(row(v)).eq("id", z.uuid().parse(id)).select("id").single());
    refresh();
  });
}

/** 4) Switch one window on or off without deleting it. */
export async function toggleAutoReplyWindow(id: string, isActive: boolean) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const db = await createClient();
    must(await db.from("auto_reply_windows").update({ is_active: z.boolean().parse(isActive) }).eq("id", z.uuid().parse(id)).select("id").single());
    refresh();
  });
}

/** 5) Delete a window. */
export async function deleteAutoReplyWindow(id: string) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const db = await createClient();
    must(await db.from("auto_reply_windows").delete().eq("id", z.uuid().parse(id)));
    refresh();
  });
}
