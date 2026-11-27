import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { TemplatesManager, type TemplateRow } from "@/components/admin/templates-manager";

export default async function AdminTemplatesPage({ params }: PageProps<"/[locale]/admin/templates">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"]);
  const t = await getTranslations("admin.templates");

  const supabase = await createClient();
  const { data } = await supabase
    .from("message_templates")
    .select("id, title, body, language")
    .order("language")
    .order("title");

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <TemplatesManager templates={(data ?? []) as TemplateRow[]} />
    </>
  );
}
