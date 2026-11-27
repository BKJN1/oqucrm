"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, must, type ActionResult } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DAYS, TIMES } from "./schemas";

/*
 * The only two places where AI output changes data - and only after the manager clicks a button.
 * Everything is validated again here: the browser (and the model) are never trusted.
 */

class NotFound extends Error {}

/** runAction + a domain "not found" mapped to the translatable code `notFound`. */
async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  const box: { notFound?: boolean } = {};
  const res = await runAction(async () => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof NotFound) {
        box.notFound = true;
        return undefined as T;
      }
      throw e;
    }
  });
  return box.notFound ? { ok: false, error: "notFound" } : res;
}

const createDealSchema = z.object({
  contactId: z.uuid(),
  courseId: z.uuid().nullable(),
  courseName: z.string().trim().max(120).nullable(),
  trialRequested: z.boolean(),
});

/** "Create deal" button: stage 'new', or 'trial_booked' when the client named a time; amount = course price. */
export async function createDealFromAi(raw: z.input<typeof createDealSchema>): Promise<ActionResult<{ dealId: string }>> {
  await requireUser();
  return run(async () => {
    const input = createDealSchema.parse(raw);
    const db = await createClient();

    const contact = (await db.from("contacts").select("id, full_name").eq("id", input.contactId).maybeSingle()).data;
    if (!contact) throw new NotFound();

    // The model may hallucinate an id: it must exist in THIS org (RLS) and be active.
    let course: { id: string; name: string; price_kzt: number } | null = null;
    if (input.courseId) {
      course = (await db.from("courses").select("id, name, price_kzt").eq("id", input.courseId).eq("is_active", true).maybeSingle()).data;
      if (!course) throw new NotFound();
    }

    const stages = must(await db.from("pipeline_stages").select("id, code, position").order("position")) as { id: string; code: string | null; position: number }[];
    const wanted = input.trialRequested ? "trial_booked" : "new";
    const stage = stages.find((s) => s.code === wanted) ?? stages.find((s) => s.code === "new") ?? stages[0];
    if (!stage) throw new NotFound();

    const top = (await db.from("deals").select("position").eq("stage_id", stage.id).order("position", { ascending: false }).limit(1).maybeSingle()).data;
    const courseLabel = course?.name ?? input.courseName;
    const deal = must(
      await db
        .from("deals")
        .insert({
          contact_id: contact.id,
          course_id: course?.id ?? null,
          stage_id: stage.id,
          title: courseLabel ? `${contact.full_name} - ${courseLabel}` : contact.full_name,
          amount_kzt: course?.price_kzt ?? 0,
          position: (top?.position ?? 0) + 1000,
        })
        .select("id")
        .single(),
    ) as { id: string };

    revalidatePath("/[locale]/deals", "page");
    revalidatePath("/[locale]/inbox", "layout");
    return { dealId: deal.id };
  });
}

const updateContactSchema = z.object({
  contactId: z.uuid(),
  phone: z.string().trim().max(32).nullable(),
  childAge: z.number().int().min(1).max(99).nullable(),
  budgetKzt: z.number().int().min(0).max(100_000_000).nullable(),
  preferredDays: z.array(z.enum(DAYS)).max(7),
  preferredTime: z.enum(TIMES).nullable(),
});

/** "+7 777 123 45 67" / "87771234567" -> "+77771234567"; null if it does not look like a phone number. */
function normalizePhone(p: string | null): string | null {
  if (!p) return null;
  let d = p.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("8")) d = `7${d.slice(1)}`;
  return d.length >= 10 && d.length <= 15 ? `+${d}` : null;
}

/** "Update contact" button: writes phone (if empty) and a one-line AI note with age/budget/schedule into contact notes. */
export async function updateContactFromAi(raw: z.input<typeof updateContactSchema>): Promise<ActionResult> {
  await requireUser();
  return run(async () => {
    const input = updateContactSchema.parse(raw);
    const db = await createClient();
    const contact = (await db.from("contacts").select("id, phone, notes").eq("id", input.contactId).maybeSingle()).data;
    if (!contact) throw new NotFound();

    const phone = normalizePhone(input.phone);
    const bits = [
      phone ? `phone ${phone}` : null,
      input.childAge != null ? `child age ${input.childAge}` : null,
      input.budgetKzt != null ? `budget ${input.budgetKzt} KZT` : null,
      input.preferredDays.length ? `days ${input.preferredDays.join("/")}` : null,
      input.preferredTime ? `time ${input.preferredTime}` : null,
    ].filter(Boolean);
    const note = bits.length ? `[AI ${new Date().toISOString().slice(0, 10)}] ${bits.join(", ")}` : null;

    const patch: { phone?: string; notes?: string; updated_at: string } = { updated_at: new Date().toISOString() };
    if (phone && !contact.phone) patch.phone = phone;
    if (note) patch.notes = contact.notes ? `${contact.notes}\n${note}` : note;
    must(await db.from("contacts").update(patch).eq("id", contact.id));

    revalidatePath("/[locale]/contacts", "layout");
    revalidatePath("/[locale]/inbox", "layout");
  });
}
