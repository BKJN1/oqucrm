import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { StagesManager, type StageRow } from "@/components/admin/stages-manager";

export default async function AdminStagesPage({ params }: PageProps<"/[locale]/admin/stages">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"]);
  const t = await getTranslations("admin.stages");

  const supabase = await createClient();
  const { data } = await supabase
    .from("pipeline_stages")
    .select("id, code, name, position, color, is_won, is_lost")
    .order("position")
    .order("name");

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <StagesManager stages={(data ?? []) as StageRow[]} />
    </>
  );
}
