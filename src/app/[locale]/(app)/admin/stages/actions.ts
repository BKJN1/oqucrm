"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const STAGE_CODES = ["new", "trial_booked", "trial_done", "paid", "lost"] as const;

const stageSchema = z.object({
  name: z.string().trim().min(1).max(60),
  code: z.enum(STAGE_CODES).nullable(), // null = custom stage
  color: z.string().min(1).max(20),
  isWon: z.boolean(),
  isLost: z.boolean(),
});

function refresh() {
  revalidatePath("/admin/stages");
  revalidatePath("/deals");
}

/** 1) Create a stage at the end of the pipeline. */
export async function createStage(input: z.input<typeof stageSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const v = stageSchema.parse(input);
    const supabase = await createClient();
    const { data: last } = await supabase
      .from("pipeline_stages").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
    must(
      await supabase.from("pipeline_stages").insert({
        name: v.name, code: v.code, color: v.color, is_won: v.isWon, is_lost: v.isLost,
        position: (last?.position ?? 0) + 1,
      }),
    );
    refresh();
  });
}

/** 2) Edit a stage. */
export async function updateStage(id: string, input: z.input<typeof stageSchema>) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    z.uuid().parse(id);
    const v = stageSchema.parse(input);
    const supabase = await createClient();
    must(
      await supabase
        .from("pipeline_stages")
        .update({ name: v.name, code: v.code, color: v.color, is_won: v.isWon, is_lost: v.isLost })
        .eq("id", id).select("id").single(),
    );
    refresh();
  });
}

/** 3) Delete a stage. deals.stage_id is ON DELETE RESTRICT -> FK error 23503 -> "inUse". */
export async function deleteStage(id: string) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    z.uuid().parse(id);
    const supabase = await createClient();
    must(await supabase.from("pipeline_stages").delete().eq("id", id));
    refresh();
  });
}

/** 4) Move a stage up/down: swap with its neighbour, then persist 1..n via the SQL function. */
export async function moveStage(id: string, direction: "up" | "down") {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    z.uuid().parse(id);
    z.enum(["up", "down"]).parse(direction);
    const supabase = await createClient();
    const rows = must(
      await supabase.from("pipeline_stages").select("id").order("position").order("name"),
    ) as { id: string }[];
    const ids = rows.map((r) => r.id);
    const i = ids.indexOf(id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    must(await supabase.rpc("reorder_pipeline_stages", { p_ids: ids }));
    refresh();
  });
}
