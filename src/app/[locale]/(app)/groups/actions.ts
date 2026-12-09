"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, requireUser } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const emptyToNull = (v: string | undefined) => (v ? v : null);

const groupSchema = z.object({
  course_id: z.uuid(),
  name: z.string().trim().min(2),
  teacher_name: z.string().trim().max(120).optional().transform(emptyToNull),
  schedule: z.string().trim().max(120).optional().transform(emptyToNull),
  capacity: z.coerce.number().int().min(1).max(500),
  start_date: z.string().optional().transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
  is_active: z.boolean().default(true),
});

export type GroupInput = z.input<typeof groupSchema>;

const id = z.uuid();

function refresh(groupId?: string) {
  revalidatePath("/[locale]/groups", "layout");
  revalidatePath("/[locale]/courses", "layout");
  if (groupId) revalidatePath(`/[locale]/groups/${groupId}`, "page");
}

// ---------------------------------------------------------------------------
// Groups (head / admin; RLS `groups_write` enforces it too)
// ---------------------------------------------------------------------------
export async function createGroup(input: GroupInput) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const values = groupSchema.parse(input);
    const supabase = await createClient();
    const row = must(await supabase.from("groups").insert(values).select("id").single());
    refresh();
    return { id: row!.id as string };
  });
}

export async function updateGroup(groupId: string, input: GroupInput) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const values = groupSchema.parse(input);
    const supabase = await createClient();
    must(await supabase.from("groups").update(values).eq("id", id.parse(groupId)));
    refresh(groupId);
  });
}

export async function toggleGroupActive(groupId: string, isActive: boolean) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const supabase = await createClient();
    must(await supabase.from("groups").update({ is_active: isActive }).eq("id", id.parse(groupId)));
    refresh(groupId);
  });
}

export async function deleteGroup(groupId: string) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const supabase = await createClient();
    must(await supabase.from("groups").delete().eq("id", id.parse(groupId)));
    refresh();
  });
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------
/** Adds a contact to a group (any signed-in user). The first payment adds lessons via a DB trigger. */
export async function addMember(groupId: string, contactId: string) {
  return runAction(async () => {
    await requireUser();
    const supabase = await createClient();
    must(await supabase.from("group_members").insert({ group_id: id.parse(groupId), contact_id: id.parse(contactId) }));
    // A contact who joins a group becomes a student.
    await supabase.from("contacts").update({ status: "student" }).eq("id", contactId).in("status", ["lead", "parent"]);
    refresh(groupId);
  });
}

export async function removeMember(groupId: string, contactId: string) {
  return runAction(async () => {
    await requireUser();
    const supabase = await createClient();
    must(await supabase.from("group_members").delete().eq("group_id", id.parse(groupId)).eq("contact_id", id.parse(contactId)));
    refresh(groupId);
  });
}

/** Manual correction of the lessons balance (head / admin). */
export async function setMemberLessons(groupId: string, contactId: string, lessonsLeft: number) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const value = z.coerce.number().int().min(-100).max(1000).parse(lessonsLeft);
    const supabase = await createClient();
    must(
      await supabase
        .from("group_members")
        .update({ lessons_left: value })
        .eq("group_id", id.parse(groupId))
        .eq("contact_id", id.parse(contactId)),
    );
    refresh(groupId);
  });
}

/** Moves a student to another group keeping the lessons balance (SQL function, one transaction). */
export async function moveMember(fromGroupId: string, toGroupId: string, contactId: string) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" });
    const supabase = await createClient();
    must(
      await supabase.rpc("move_group_member", {
        p_contact: id.parse(contactId),
        p_from: id.parse(fromGroupId),
        p_to: id.parse(toGroupId),
      }),
    );
    refresh(fromGroupId);
    refresh(toGroupId);
  });
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------
const attendanceSchema = z.object({
  groupId: z.uuid(),
  lessonDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  marks: z.array(z.object({ contactId: z.uuid(), present: z.boolean() })).min(1).max(500),
});

/**
 * Upserts one lesson's attendance (unique group_id + contact_id + lesson_date).
 * DB trigger `attendance_apply_lesson` consumes / returns a lesson when `present` changes.
 */
export async function saveAttendance(input: z.input<typeof attendanceSchema>) {
  return runAction(async () => {
    await requireRole(["admin", "head"], { mode: "throw" }); // attendance changes the lessons balance
    const { groupId, lessonDate, marks } = attendanceSchema.parse(input);
    const supabase = await createClient();
    must(
      await supabase.from("attendance").upsert(
        marks.map((m) => ({ group_id: groupId, contact_id: m.contactId, lesson_date: lessonDate, present: m.present })),
        { onConflict: "group_id,contact_id,lesson_date" },
      ),
    );
    refresh(groupId);
  });
}
