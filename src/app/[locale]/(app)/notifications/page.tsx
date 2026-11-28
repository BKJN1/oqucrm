import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { NotificationsList } from "@/components/notifications/notifications-list";
import { NOTIFICATION_SELECT, type NotificationRow } from "@/components/notifications/types";

export default async function NotificationsPage({ params }: PageProps<"/[locale]/notifications">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("notifications");
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select(NOTIFICATION_SELECT)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <NotificationsList items={(data ?? []) as NotificationRow[]} />
    </>
  );
}
