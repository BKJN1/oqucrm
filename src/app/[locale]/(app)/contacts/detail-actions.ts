"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ForbiddenError, requireUser } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { idSchema, noteBodySchema, taskSchema } from "./schemas";

/** Notes and tasks on the contact detail page. */
function refresh() {
  revalidatePath("/[locale]/contacts/[id]", "page");
  revalidatePath("/[locale]/tasks", "page");
}

function assertAffected(rows: unknown[] | null) {
  if (!rows || rows.length === 0) throw new ForbiddenError();
}

// ----- notes (RLS: only the author or head/admin can edit / delete) -----

export async function addNote(contactId: string, body: string) {
  return runAction(async () => {
    await requireUser();
    const supabase = await createClient();
    must(await supabase.from("notes").insert({ contact_id: idSchema.parse(contactId), body: noteBodySchema.parse(body) }));
    refresh();
  });
}

export async function updateNote(id: string, body: string) {
  return runAction(async () => {
    await requireUser();
    const supabase = await createClient();
    const rows = must(await supabase.from("notes").update({ body: noteBodySchema.parse(body) }).eq("id", idSchema.parse(id)).select("id"));
    assertAffected(rows);
    refresh();
  });
}

export async function deleteNote(id: string) {
  return runAction(async () => {
    await requireUser();
    const supabase = await createClient();
    assertAffected(must(await supabase.from("notes").delete().eq("id", idSchema.parse(id)).select("id")));
    refresh();
  });
}

// ----- tasks -----

export async function createContactTask(contactId: string, input: z.input<typeof taskSchema>) {
  return runAction(async () => {
    await requireUser();
    const cid = idSchema.parse(contactId);
    const { title, due_at, priority } = taskSchema.parse(input);
    const supabase = await createClient();
    // the contact must be visible to this user (RLS) — tasks_insert itself only checks the organisation
    assertAffected(must(await supabase.from("contacts").select("id").eq("id", cid)));
    must(
      await supabase.from("tasks").insert({
        title,
        priority,
        contact_id: cid,
        // datetime-local has no zone: the centre works in Asia/Almaty (UTC+5)
        due_at: due_at ? new Date(`${due_at}:00+05:00`).toISOString() : null,
      }),
    );
    refresh();
  });
}

export async function toggleTaskDone(id: string, done: boolean) {
  return runAction(async () => {
    await requireUser();
    const supabase = await createClient();
    const rows = must(
      await supabase
        .from("tasks")
        .update({ done: z.boolean().parse(done), done_at: done ? new Date().toISOString() : null })
        .eq("id", idSchema.parse(id))
        .select("id"),
    );
    assertAffected(rows);
    refresh();
  });
}

export async function deleteTask(id: string) {
  return runAction(async () => {
    await requireUser();
    const supabase = await createClient();
    assertAffected(must(await supabase.from("tasks").delete().eq("id", idSchema.parse(id)).select("id")));
    refresh();
  });
}
