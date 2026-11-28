import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { OrganizationForm, type OrgData } from "@/components/admin/organization-form";

export default async function AdminOrganizationPage({ params }: PageProps<"/[locale]/admin/organization">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const admin = await requireRole(["admin"]);
  const t = await getTranslations("admin.organization");

  const supabase = await createClient();
  const { data } = await supabase
    .from("organizations")
    .select("name, slug, default_locale, telegram_bot_username, ai_profile, payment_details")
    .eq("id", admin.orgId)
    .single();
  if (!data) notFound();

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <OrganizationForm org={data as OrgData} />
    </>
  );
}
