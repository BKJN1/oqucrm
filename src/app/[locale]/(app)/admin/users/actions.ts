"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { runAction, must } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const roleSchema = z.enum(["admin", "head", "manager"]);
const localeSchema = z.enum(["en", "ru", "kk"]);
const idSchema = z.uuid();

const createSchema = z.object({
  email: z.email(),
  fullName: z.string().trim().min(2),
  password: z.string().min(8),
  role: roleSchema,
  locale: localeSchema,
});

const updateSchema = z.object({
  id: idSchema,
  fullName: z.string().trim().min(2),
  phone: z.string().trim().max(32).optional().default(""),
  role: roleSchema,
  locale: localeSchema,
});

/** Error that runAction maps to a translated code (errors.json). */
const codeError = (code: string, message: string) => Object.assign(new Error(message), { code });

/** Supabase Auth admin API errors -> Postgres-like codes understood by runAction. */
function authFail(error: { code?: string; message: string }): never {
  if (error.code === "email_exists" || error.code === "user_already_exists") throw codeError("23505", error.message);
  throw codeError(error.code ?? "unknown", error.message);
}

/** Make sure the target user belongs to the admin's organization (RLS hides other orgs' profiles). */
async function assertInOrg(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();
  if (!data) throw codeError("42501", "not in organization");
}

/** 1) Create a user: auth account via the secret client; the DB trigger creates the profile. */
export async function createUser(input: z.input<typeof createSchema>) {
  return runAction(async () => {
    const admin = await requireRole(["admin"], { mode: "throw" });
    const v = createSchema.parse(input);
    const { error } = await createAdminClient().auth.admin.createUser({
      email: v.email,
      password: v.password,
      email_confirm: true,
      user_metadata: { full_name: v.fullName, locale: v.locale },
      app_metadata: { role: v.role, org_id: admin.orgId }, // read by handle_new_user()
    });
    if (error) authFail(error);
    revalidatePath("/admin/users");
  });
}

/** 2) Edit profile fields (user-scoped client: RLS + protect_profile_columns allow admins). */
export async function updateUser(input: z.input<typeof updateSchema>) {
  return runAction(async () => {
    const admin = await requireRole(["admin"], { mode: "throw" });
    const v = updateSchema.parse(input);
    if (v.id === admin.id && v.role !== "admin") throw codeError("selfAction", "cannot demote yourself");
    const supabase = await createClient();
    must(
      await supabase
        .from("profiles")
        .update({ full_name: v.fullName, phone: v.phone || null, role: v.role, locale: v.locale })
        .eq("id", v.id)
        .select("id")
        .single(),
    );
    revalidatePath("/admin/users");
  });
}

/** 3) Activate / deactivate (deactivated users are signed out by getCurrentUser). */
export async function setUserActive(id: string, active: boolean) {
  return runAction(async () => {
    const admin = await requireRole(["admin"], { mode: "throw" });
    idSchema.parse(id);
    if (id === admin.id) throw codeError("selfAction", "cannot deactivate yourself");
    const supabase = await createClient();
    must(await supabase.from("profiles").update({ is_active: active }).eq("id", id).select("id").single());
    revalidatePath("/admin/users");
  });
}

/** 4) Reset password via the Auth admin API. */
export async function resetUserPassword(id: string, password: string) {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    idSchema.parse(id);
    z.string().min(8).parse(password);
    await assertInOrg(id);
    const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
    if (error) authFail(error);
  });
}

/** 5) Delete the auth user (profile is removed by ON DELETE CASCADE). Never yourself. */
export async function deleteUser(id: string) {
  return runAction(async () => {
    const admin = await requireRole(["admin"], { mode: "throw" });
    idSchema.parse(id);
    if (id === admin.id) throw codeError("selfAction", "cannot delete yourself");
    await assertInOrg(id);
    const { error } = await createAdminClient().auth.admin.deleteUser(id);
    if (error) authFail(error);
    revalidatePath("/admin/users");
  });
}
