// PLACEHOLDER — owned by the Dashboard work package.
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/shell/page-header";

export default async function DashboardPage({ params }: PageProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("nav");
  return <PageHeader title={t("dashboard")} description={user.fullName} />;
}
