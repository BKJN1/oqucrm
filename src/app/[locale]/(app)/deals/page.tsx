import { getTranslations, setRequestLocale } from "next-intl/server";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { DealsView } from "@/components/deals/deals-view";
import { DEAL_SELECT, type CourseOption, type DealRow, type Option, type StageRow } from "@/components/deals/types";
import { loadFormOptions, serverNow } from "./form-options";

export default async function DealsPage({ params }: PageProps<"/[locale]/deals">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("deals");
  const supabase = await createClient();

  const [stagesRes, dealsRes, options] = await Promise.all([
    supabase.from("pipeline_stages").select("id, code, name, position, color, is_won, is_lost").order("position"),
    supabase.from("deals").select(DEAL_SELECT).order("position"),
    loadFormOptions(isHeadOrAdmin(user)),
  ]);

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <DealsView
        stages={(stagesRes.data ?? []) as StageRow[]}
        deals={(dealsRes.data ?? []) as unknown as DealRow[]}
        contacts={options.contacts satisfies Option[]}
        courses={options.courses satisfies CourseOption[]}
        owners={options.owners}
        canDelete={isHeadOrAdmin(user)}
        nowMs={serverNow()}
      />
    </>
  );
}
