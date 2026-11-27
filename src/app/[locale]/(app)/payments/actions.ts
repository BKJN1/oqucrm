"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, requireUser } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const METHODS = ["cash", "card", "kaspi", "transfer"] as const;
const emptyToNull = (v: string | undefined) => (v ? v : null);

const createSchema = z.object({
  contact_id: z.uuid(),
  group_id: z.string().optional().transform(emptyToNull).pipe(z.uuid().nullable()),
  deal_id: z.string().optional().transform(emptyToNull).pipe(z.uuid().nullable()),
  amount_kzt: z.coerce.number().int().min(1).max(100_000_000),
  method: z.enum(METHODS),
  lessons_added: z.coerce.number().int().min(0).max(1000),
  paid_at: z.string().datetime({ offset: true }),
  note: z.string().trim().max(500).optional().transform(emptyToNull),
});

const updateSchema = z.object({
  amount_kzt: z.coerce.number().int().min(1).max(100_000_000),
  method: z.enum(METHODS),
  note: z.string().trim().max(500).optional().transform(emptyToNull),
});

export type PaymentCreateInput = z.input<typeof createSchema>;
export type PaymentUpdateInput = z.input<typeof updateSchema>;

function refresh() {
  revalidatePath("/[locale]/payments", "layout");
  revalidatePath("/[locale]/groups", "layout");
}

/** Any signed-in user may record a payment. The DB trigger adds `lessons_added` to group_members. */
export async function createPayment(input: PaymentCreateInput) {
  return runAction(async () => {
    await requireUser();
    const values = createSchema.parse(input);
    // Lessons are only added when the payment is tied to a group.
    const row = { ...values, lessons_added: values.group_id ? values.lessons_added : 0 };
    const supabase = await createClient();
    must(await supabase.from("payments").insert(row));
    refresh();
  });
}

/** Head / admin: amount, method and note only (lessons are not recalculated). */
export async function updatePayment(paymentId: string, input: PaymentUpdateInput) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const values = updateSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("payments").update(values).eq("id", z.uuid().parse(paymentId)));
    refresh();
  });
}

/** Admin only. A DB trigger takes the added lessons back from the group balance. */
export async function deletePayment(paymentId: string) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const supabase = await createClient();
    must(await supabase.from("payments").delete().eq("id", z.uuid().parse(paymentId)));
    refresh();
  });
}
