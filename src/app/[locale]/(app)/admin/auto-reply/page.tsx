import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { AutoReplyManager, type WindowRow } from "@/components/admin/auto-reply-manager";

export default async function AdminAutoReplyPage({ params }: PageProps<"/[locale]/admin/auto-reply">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const admin = await requireRole(["admin"]);
  const t = await getTranslations("admin.autoReply");

  const db = await createClient();
  const [{ data: org }, { data: windows }, { data: activeNow }] = await Promise.all([
    db.from("organizations").select("auto_reply_mode").eq("id", admin.orgId).single(),
    db.from("auto_reply_windows").select("id, label, days, start_time, end_time, is_active").order("start_time"),
    db.rpc("auto_reply_active", { p_org: admin.orgId }),
  ]);

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <AutoReplyManager
        mode={(org?.auto_reply_mode ?? "off") as "off" | "schedule" | "always"}
        activeNow={!!activeNow}
        windows={((windows ?? []) as { id: string; label: string; days: number[]; start_time: string; end_time: string; is_active: boolean }[]).map(
          (w): WindowRow => ({ id: w.id, label: w.label, days: w.days, startTime: w.start_time.slice(0, 5), endTime: w.end_time.slice(0, 5), isActive: w.is_active }),
        )}
      />
    </>
  );
}
