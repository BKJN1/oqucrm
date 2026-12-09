"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { isHeadOrAdmin, requireRole, requireUser } from "@/lib/auth";
import { must, runAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const dealSchema = z.object({
  contact_id: z.uuid(),
  course_id: z.uuid().nullish(),
  stage_id: z.uuid(),
  owner_id: z.uuid().nullish(),
  title: z.string().trim().min(1).max(200),
  amount_kzt: z.number().int().min(0).max(2_000_000_000),
  trial_at: z.iso.datetime().nullish(),
});
export type DealInput = z.input<typeof dealSchema>;

const idSchema = z.uuid();
const idsSchema = z.array(z.uuid()).min(1).max(200);
const reasonSchema = z.string().trim().min(1).max(500);
const bodySchema = z.string().trim().min(1).max(4000);

function refresh() {
  revalidatePath("/[locale]/deals", "page");
  revalidatePath("/[locale]/deals/[id]", "page");
  revalidatePath("/[locale]/dashboard", "page");
  // The deal form is also opened from the inbox contact panel, and the contact page lists deals.
  revalidatePath("/[locale]/inbox", "page");
  revalidatePath("/[locale]/contacts/[id]", "page");
}

/** Largest `position` in a stage + 1000 = "put the card at the bottom". */
async function nextPosition(supabase: Supabase, stageId: string) {
  const { data } = await supabase
    .from("deals")
    .select("position")
    .eq("stage_id", stageId)
    .order("position", { ascending: false })
    .limit(1);
  return ((data?.[0]?.position as number | undefined) ?? 0) + 1000;
}

/** Shared by drag&drop, stage select, mark won/lost and reopen. Sets/clears closed_at and lost_reason. */
async function applyStage(supabase: Supabase, dealId: string, stageId: string, position?: number, lostReason?: string) {
  const stage = must(await supabase.from("pipeline_stages").select("id, is_won, is_lost").eq("id", stageId).single())!;
  if (stage.is_lost && !lostReason) {
    throw new z.ZodError([{ code: "custom", path: ["lost_reason"], message: "required" }]);
  }
  const closed = stage.is_won || stage.is_lost;
  must(
    await supabase
      .from("deals")
      .update({
        stage_id: stageId,
        position: position ?? (await nextPosition(supabase, stageId)),
        closed_at: closed ? new Date().toISOString() : null,
        lost_reason: stage.is_lost ? lostReason : null,
      })
      .eq("id", dealId),
  );
}

async function firstStage(supabase: Supabase, kind: "won" | "lost" | "open") {
  let q = supabase.from("pipeline_stages").select("id").order("position", { ascending: true }).limit(1);
  q = kind === "won" ? q.eq("is_won", true) : kind === "lost" ? q.eq("is_lost", true) : q.eq("is_won", false).eq("is_lost", false);
  const { data } = await q;
  const id = data?.[0]?.id as string | undefined;
  if (!id) throw Object.assign(new Error("stage not found"), { code: "PGRST116" });
  return id;
}

/** Create a deal at the bottom of its stage. Managers always own their deals. */
export async function createDeal(input: DealInput) {
  const user = await requireUser();
  return runAction(async () => {
    const v = dealSchema.parse(input);
    const supabase = await createClient();
    const stage = must(await supabase.from("pipeline_stages").select("is_won, is_lost").eq("id", v.stage_id).single())!;
    const row = must(
      await supabase
        .from("deals")
        .insert({
          contact_id: v.contact_id,
          course_id: v.course_id ?? null,
          stage_id: v.stage_id,
          owner_id: isHeadOrAdmin(user) ? (v.owner_id ?? user.id) : user.id,
          title: v.title,
          amount_kzt: v.amount_kzt,
          trial_at: v.trial_at ?? null,
          position: await nextPosition(supabase, v.stage_id),
          closed_at: stage.is_won ? new Date().toISOString() : null,
        })
        .select("id")
        .single(),
    )!;
    refresh();
    return { id: row.id as string };
  });
}

/** Edit all fields of a deal (stage changes go through applyStage so closed_at stays correct). */
export async function updateDeal(id: string, input: DealInput, lostReason?: string) {
  const user = await requireUser();
  return runAction(async () => {
    const dealId = idSchema.parse(id);
    const v = dealSchema.parse(input);
    const supabase = await createClient();
    const current = must(await supabase.from("deals").select("stage_id").eq("id", dealId).single())!;
    const patch: Record<string, unknown> = {
      contact_id: v.contact_id,
      course_id: v.course_id ?? null,
      title: v.title,
      amount_kzt: v.amount_kzt,
      trial_at: v.trial_at ?? null,
    };
    if (isHeadOrAdmin(user) && v.owner_id) patch.owner_id = v.owner_id;
    must(await supabase.from("deals").update(patch).eq("id", dealId));
    if (current.stage_id !== v.stage_id) {
      await applyStage(supabase, dealId, v.stage_id, undefined, lostReason ? reasonSchema.parse(lostReason) : undefined);
    }
    refresh();
  });
}

/** Drag & drop: new stage + float position (midpoint between neighbours, computed by the board). */
export async function moveDeal(id: string, stageId: string, position: number, lostReason?: string) {
  await requireUser();
  return runAction(async () => {
    const dealId = idSchema.parse(id);
    const stage = idSchema.parse(stageId);
    const pos = z.number().finite().parse(position);
    const supabase = await createClient();
    await applyStage(supabase, dealId, stage, pos, lostReason ? reasonSchema.parse(lostReason) : undefined);
    refresh();
  });
}

/** Stage select on the detail page (card goes to the bottom of the new stage). */
export async function changeDealStage(id: string, stageId: string, lostReason?: string) {
  await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    await applyStage(
      supabase,
      idSchema.parse(id),
      idSchema.parse(stageId),
      undefined,
      lostReason ? reasonSchema.parse(lostReason) : undefined,
    );
    refresh();
  });
}

/** Bulk stage change from the table view. */
export async function bulkChangeStage(ids: string[], stageId: string, lostReason?: string) {
  await requireUser();
  return runAction(async () => {
    const list = idsSchema.parse(ids);
    const stage = idSchema.parse(stageId);
    const supabase = await createClient();
    for (const dealId of list) {
      await applyStage(supabase, dealId, stage, undefined, lostReason ? reasonSchema.parse(lostReason) : undefined);
    }
    refresh();
  });
}

export async function markDealWon(id: string) {
  await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    await applyStage(supabase, idSchema.parse(id), await firstStage(supabase, "won"));
    refresh();
  });
}

export async function markDealLost(id: string, reason: string) {
  await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    await applyStage(supabase, idSchema.parse(id), await firstStage(supabase, "lost"), undefined, reasonSchema.parse(reason));
    refresh();
  });
}

/** Reopen a closed deal: back to the first open stage, closed_at and lost_reason cleared. */
export async function reopenDeal(id: string) {
  await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    await applyStage(supabase, idSchema.parse(id), await firstStage(supabase, "open"));
    refresh();
  });
}

/** Only head/admin can delete (also enforced by RLS). */
export async function deleteDeal(id: string) {
  await requireRole(["admin", "head"], { mode: "throw" });
  return runAction(async () => {
    const supabase = await createClient();
    must(await supabase.from("deals").delete().eq("id", idSchema.parse(id)));
    refresh();
  });
}

export async function bulkDeleteDeals(ids: string[]) {
  await requireRole(["admin", "head"], { mode: "throw" });
  return runAction(async () => {
    const list = idsSchema.parse(ids);
    const supabase = await createClient();
    must(await supabase.from("deals").delete().in("id", list));
    refresh();
  });
}

/** Copy a deal into the first open stage, owned by the current user. */
export async function duplicateDeal(id: string) {
  const user = await requireUser();
  const t = await getTranslations("deals");
  return runAction(async () => {
    const supabase = await createClient();
    const src = must(
      await supabase
        .from("deals")
        .select("contact_id, course_id, title, amount_kzt, trial_at")
        .eq("id", idSchema.parse(id))
        .single(),
    )!;
    const stageId = await firstStage(supabase, "open");
    const row = must(
      await supabase
        .from("deals")
        .insert({
          contact_id: src.contact_id,
          course_id: src.course_id,
          stage_id: stageId,
          owner_id: user.id,
          title: t("copyTitle", { title: src.title }),
          amount_kzt: src.amount_kzt,
          trial_at: src.trial_at,
          position: await nextPosition(supabase, stageId),
        })
        .select("id")
        .single(),
    )!;
    refresh();
    return { id: row.id as string };
  });
}

// ---- Notes on a deal ------------------------------------------------------

export async function addDealNote(dealId: string, body: string) {
  await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    must(await supabase.from("notes").insert({ deal_id: idSchema.parse(dealId), body: bodySchema.parse(body) }));
    refresh();
  });
}

export async function updateDealNote(noteId: string, body: string) {
  await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    must(await supabase.from("notes").update({ body: bodySchema.parse(body) }).eq("id", idSchema.parse(noteId)));
    refresh();
  });
}

export async function deleteDealNote(noteId: string) {
  await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    must(await supabase.from("notes").delete().eq("id", idSchema.parse(noteId)));
    refresh();
  });
}
