import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { UsersManager, type UserRow } from "@/components/admin/users-manager";
import { RoleMatrix } from "@/components/admin/role-matrix";

export default async function AdminUsersPage({ params }: PageProps<"/[locale]/admin/users">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const admin = await requireRole(["admin"]);
  const t = await getTranslations("admin.users");

  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, locale, is_active, created_at")
    .order("created_at");

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <UsersManager users={(data ?? []) as UserRow[]} currentUserId={admin.id} />
      <RoleMatrix />
    </div>
  );
}
