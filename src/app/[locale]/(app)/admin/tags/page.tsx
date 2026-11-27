import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { TagsManager, type TagRow } from "@/components/admin/tags-manager";

export default async function AdminTagsPage({ params }: PageProps<"/[locale]/admin/tags">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"]);
  const t = await getTranslations("admin.tags");

  const supabase = await createClient();
  const { data } = await supabase.from("tags").select("id, name, color").order("name");

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <TagsManager tags={(data ?? []) as TagRow[]} />
    </>
  );
}
