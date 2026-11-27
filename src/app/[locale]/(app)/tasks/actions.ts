"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { must, runAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullish(),
  due_at: z.iso.datetime().nullish(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  assignee_id: z.uuid().nullish(),
  deal_id: z.uuid().nullish(),
  contact_id: z.uuid().nullish(),
});
export type TaskInput = z.input<typeof taskSchema>;

const idSchema = z.uuid();
const idsSchema = z.array(z.uuid()).min(1).max(200);

function refresh() {
  revalidatePath("/[locale]/tasks", "page");
  revalidatePath("/[locale]/deals/[id]", "page");
  revalidatePath("/[locale]/dashboard", "page");
}

/** Create a task. Managers can only assign tasks to themselves (head/admin can assign to anyone). */
export async function createTask(input: TaskInput) {
  const user = await requireUser();
  return runAction(async () => {
    const v = taskSchema.parse(input);
    const supabase = await createClient();
    const assignee = isHeadOrAdmin(user) ? (v.assignee_id ?? user.id) : user.id;
    const row = must(
      await supabase
        .from("tasks")
        .insert({
          title: v.title,
          description: v.description || null,
          due_at: v.due_at ?? null,
          priority: v.priority,
          assignee_id: assignee,
          deal_id: v.deal_id ?? null,
          contact_id: v.contact_id ?? null,
        })
        .select("id")
        .single(),
    )!;
    refresh();
    return { id: row.id as string };
  });
}

export async function updateTask(id: string, input: TaskInput) {
  const user = await requireUser();
  return runAction(async () => {
    const taskId = idSchema.parse(id);
    const v = taskSchema.parse(input);
    const supabase = await createClient();
    const patch: Record<string, unknown> = {
      title: v.title,
      description: v.description || null,
      due_at: v.due_at ?? null,
      priority: v.priority,
      deal_id: v.deal_id ?? null,
      contact_id: v.contact_id ?? null,
    };
    // Only head/admin may change the assignee.
    if (isHeadOrAdmin(user) && v.assignee_id) patch.assignee_id = v.assignee_id;
    must(await supabase.from("tasks").update(patch).eq("id", taskId));
    refresh();
  });
}

/** Mark a task done / not done (sets or clears done_at). */
export async function toggleTask(id: string, done: boolean) {
  await requireUser();
  return runAction(async () => {
    const taskId = idSchema.parse(id);
    const supabase = await createClient();
    must(
      await supabase
        .from("tasks")
        .update({ done, done_at: done ? new Date().toISOString() : null })
        .eq("id", taskId),
    );
    refresh();
  });
}

export async function deleteTask(id: string) {
  await requireUser();
  return runAction(async () => {
    const taskId = idSchema.parse(id);
    const supabase = await createClient();
    must(await supabase.from("tasks").delete().eq("id", taskId));
    refresh();
  });
}

/** Bulk: complete several tasks at once. */
export async function bulkCompleteTasks(ids: string[]) {
  await requireUser();
  return runAction(async () => {
    const list = idsSchema.parse(ids);
    const supabase = await createClient();
    must(await supabase.from("tasks").update({ done: true, done_at: new Date().toISOString() }).in("id", list));
    refresh();
  });
}

/** Bulk: delete several tasks (RLS lets only the creator or head/admin do it). */
export async function bulkDeleteTasks(ids: string[]) {
  await requireUser();
  return runAction(async () => {
    const list = idsSchema.parse(ids);
    const supabase = await createClient();
    must(await supabase.from("tasks").delete().in("id", list));
    refresh();
  });
}

/** Quick "snooze": push the due date one day forward (from now if it is empty or already past). */
export async function snoozeTask(id: string) {
  await requireUser();
  return runAction(async () => {
    const taskId = idSchema.parse(id);
    const supabase = await createClient();
    const task = must(await supabase.from("tasks").select("due_at").eq("id", taskId).single())!;
    const base = task.due_at && new Date(task.due_at).getTime() > Date.now() ? new Date(task.due_at).getTime() : Date.now();
    must(await supabase.from("tasks").update({ due_at: new Date(base + 86_400_000).toISOString() }).eq("id", taskId));
    refresh();
  });
}
