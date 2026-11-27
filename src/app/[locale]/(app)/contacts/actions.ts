"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ForbiddenError, isHeadOrAdmin, requireRole, requireUser } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { SOURCES, STATUSES, type Source, type Status, type TagRow } from "@/components/contacts/constants";
import { contactSchema, idSchema, idsSchema, tagSchema, type ContactInput } from "./schemas";
import { parseCsv } from "./csv";

/** Refresh the list and every detail page (all locales). */
function refresh() {
  revalidatePath("/[locale]/contacts", "page");
  revalidatePath("/[locale]/contacts/[id]", "page");
}

/** RLS silently filters rows it does not allow: 0 affected rows means "no permission / not found". */
function assertAffected<T>(rows: T[] | null): T[] {
  if (!rows || rows.length === 0) throw new ForbiddenError();
  return rows;
}

const ROLES_ALL = ["admin", "head", "manager"] as const;
const ROLES_HEAD = ["admin", "head"] as const;

// ---------------------------------------------------------------------------
// Contact CRUD
// ---------------------------------------------------------------------------

export async function createContact(input: ContactInput) {
  return runAction(async () => {
    const user = await requireUser();
    const { owner_id, ...fields } = contactSchema.parse(input);
    const supabase = await createClient();
    // Managers always own what they create (DB default owner_id = auth.uid()); head/admin may pick an owner.
    const row = isHeadOrAdmin(user) && owner_id ? { ...fields, owner_id } : fields;
    const created = must(await supabase.from("contacts").insert(row).select("id").single());
    refresh();
    return { id: (created as { id: string }).id };
  });
}

export async function updateContact(id: string, input: ContactInput) {
  return runAction(async () => {
    const user = await requireUser();
    idSchema.parse(id);
    const { owner_id, ...fields } = contactSchema.parse(input);
    const supabase = await createClient();
    const patch = isHeadOrAdmin(user) && owner_id ? { ...fields, owner_id } : fields;
    const rows = must(await supabase.from("contacts").update(patch).eq("id", id).select("id"));
    assertAffected(rows);
    refresh();
  });
}

export async function deleteContact(id: string) {
  return runAction(async () => {
    await requireRole([...ROLES_HEAD], { mode: "throw" });
    idSchema.parse(id);
    const supabase = await createClient();
    assertAffected(must(await supabase.from("contacts").delete().eq("id", id).select("id")));
    refresh();
  });
}

// ---------------------------------------------------------------------------
// Bulk actions (list page)
// ---------------------------------------------------------------------------

export async function bulkChangeStatus(ids: string[], status: Status) {
  return runAction(async () => {
    await requireRole([...ROLES_ALL], { mode: "throw" });
    const supabase = await createClient();
    const rows = must(
      await supabase.from("contacts").update({ status: z.enum(STATUSES).parse(status) }).in("id", idsSchema.parse(ids)).select("id"),
    );
    const affected = assertAffected(rows);
    refresh();
    return { count: affected.length };
  });
}

export async function bulkAssignOwner(ids: string[], ownerId: string) {
  return runAction(async () => {
    await requireRole([...ROLES_HEAD], { mode: "throw" });
    const supabase = await createClient();
    const rows = must(
      await supabase.from("contacts").update({ owner_id: idSchema.parse(ownerId) }).in("id", idsSchema.parse(ids)).select("id"),
    );
    const affected = assertAffected(rows);
    refresh();
    return { count: affected.length };
  });
}

export async function bulkAddTag(ids: string[], tagId: string) {
  return runAction(async () => {
    await requireRole([...ROLES_ALL], { mode: "throw" });
    const supabase = await createClient();
    const tag = idSchema.parse(tagId);
    const links = idsSchema.parse(ids).map((contact_id) => ({ contact_id, tag_id: tag }));
    must(await supabase.from("contact_tags").upsert(links, { onConflict: "contact_id,tag_id", ignoreDuplicates: true }));
    refresh();
    return { count: links.length };
  });
}

export async function bulkDeleteContacts(ids: string[]) {
  return runAction(async () => {
    await requireRole([...ROLES_HEAD], { mode: "throw" });
    const supabase = await createClient();
    const rows = must(await supabase.from("contacts").delete().in("id", idsSchema.parse(ids)).select("id"));
    const affected = assertAffected(rows);
    refresh();
    return { count: affected.length };
  });
}

// ---------------------------------------------------------------------------
// Tags on a contact
// ---------------------------------------------------------------------------

export async function addTagToContact(contactId: string, tagId: string) {
  return runAction(async () => {
    await requireRole([...ROLES_ALL], { mode: "throw" });
    const supabase = await createClient();
    must(
      await supabase
        .from("contact_tags")
        .upsert({ contact_id: idSchema.parse(contactId), tag_id: idSchema.parse(tagId) }, { onConflict: "contact_id,tag_id", ignoreDuplicates: true }),
    );
    refresh();
  });
}

export async function removeTagFromContact(contactId: string, tagId: string) {
  return runAction(async () => {
    await requireRole([...ROLES_ALL], { mode: "throw" });
    const supabase = await createClient();
    must(await supabase.from("contact_tags").delete().eq("contact_id", idSchema.parse(contactId)).eq("tag_id", idSchema.parse(tagId)));
    refresh();
  });
}

/** Head/admin only (RLS on `tags`): create a new tag and attach it to the contact. */
export async function createTagForContact(contactId: string, input: { name: string; color: string }) {
  return runAction(async () => {
    await requireRole([...ROLES_HEAD], { mode: "throw" });
    const supabase = await createClient();
    const cid = idSchema.parse(contactId);
    const tag = tagSchema.parse(input);
    const created = must(await supabase.from("tags").insert(tag).select("id, name, color").single()) as TagRow;
    must(await supabase.from("contact_tags").insert({ contact_id: cid, tag_id: created.id }));
    refresh();
    return created;
  });
}

// ---------------------------------------------------------------------------
// CSV import: columns full_name,phone,email,source,status
// ---------------------------------------------------------------------------

const MAX_IMPORT_ROWS = 1000;
export type ImportReport = {
  inserted: number;
  errors: { line: number; error: "fullNameRequired" | "invalidEmail" | "invalidSource" | "invalidStatus" }[];
};

export async function importContactsCsv(formData: FormData) {
  return runAction(async (): Promise<ImportReport> => {
    await requireRole([...ROLES_ALL], { mode: "throw" });
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0 || file.size > 2_000_000) throw new z.ZodError([]);

    const table = parseCsv(await file.text());
    const header = (table[0] ?? []).map((h) => h.trim().toLowerCase());
    const col = (name: string) => header.indexOf(name);
    if (col("full_name") === -1) throw new z.ZodError([]);
    if (table.length - 1 > MAX_IMPORT_ROWS) throw new z.ZodError([]);

    const valid: Record<string, string | null>[] = [];
    const errors: ImportReport["errors"] = [];

    table.slice(1).forEach((cells, i) => {
      const line = i + 2; // 1-based, the header is line 1
      const get = (name: string) => (col(name) === -1 ? "" : (cells[col(name)] ?? "").trim());
      const source = (get("source") || "other").toLowerCase();
      const status = (get("status") || "lead").toLowerCase();
      const email = get("email");

      if (!get("full_name")) return void errors.push({ line, error: "fullNameRequired" });
      if (email && !z.email().safeParse(email).success) return void errors.push({ line, error: "invalidEmail" });
      if (!(SOURCES as readonly string[]).includes(source)) return void errors.push({ line, error: "invalidSource" });
      if (!(STATUSES as readonly string[]).includes(status)) return void errors.push({ line, error: "invalidStatus" });

      valid.push({
        full_name: get("full_name").slice(0, 200),
        phone: get("phone").slice(0, 40) || null,
        email: email || null,
        source: source as Source,
        status: status as Status,
      });
    });

    if (valid.length > 0) {
      const supabase = await createClient();
      must(await supabase.from("contacts").insert(valid)); // owner_id defaults to the importing user
      refresh();
    }
    return { inserted: valid.length, errors };
  });
}
