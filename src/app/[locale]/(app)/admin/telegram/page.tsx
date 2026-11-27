import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { getBotToken, getMe, getWebhookInfo } from "@/lib/telegram/api";
import { PageHeader } from "@/components/shell/page-header";
import { TelegramSetup } from "@/components/inbox/telegram-setup";

export default async function TelegramAdminPage({ params }: PageProps<"/[locale]/admin/telegram">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"]);
  const t = await getTranslations("inbox.admin");

  const hasToken = !!getBotToken();
  const [me, info] = hasToken ? await Promise.all([getMe(), getWebhookInfo()]) : [null, null];

  // Only presence of env vars is reported, never their values.
  const env = [
    { name: "TELEGRAM_BOT_TOKEN", required: true, set: hasToken, hint: t("envToken") },
    { name: "TELEGRAM_WEBHOOK_SECRET", required: true, set: !!process.env.TELEGRAM_WEBHOOK_SECRET, hint: t("envSecret") },
    { name: "DEFAULT_ORG_ID", required: false, set: !!process.env.DEFAULT_ORG_ID, hint: t("envOrg") },
    { name: "ALLOW_SIMULATE", required: false, set: process.env.ALLOW_SIMULATE === "1", hint: t("envSimulate") },
  ];

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <TelegramSetup
        bot={me ? (me.ok ? { ok: true, username: me.result.username ?? "", name: me.result.first_name } : { ok: false, error: me.description }) : null}
        webhook={
          info
            ? info.ok
              ? {
                  ok: true,
                  url: info.result.url,
                  pending: info.result.pending_update_count,
                  lastError: info.result.last_error_message ?? null,
                }
              : { ok: false, error: info.description }
            : null
        }
        env={env}
      />
    </>
  );
}
