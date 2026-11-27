"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { registerWebhook, removeWebhook } from "@/app/[locale]/(app)/admin/telegram/actions";

type Props = {
  bot: { ok: true; username: string; name: string } | { ok: false; error: string } | null;
  webhook: { ok: true; url: string; pending: number; lastError: string | null } | { ok: false; error: string } | null;
  env: { name: string; required: boolean; set: boolean; hint: string }[];
};

export function TelegramSetup({ bot, webhook, env }: Props) {
  const t = useTranslations("inbox.admin");
  const te = useTranslations("errors");
  const tc = useTranslations("common");
  const router = useRouter();
  const [baseUrl, setBaseUrl] = useState("");
  const [pending, startTransition] = useTransition();

  function register() {
    startTransition(async () => {
      const res = await registerWebhook({ baseUrl: baseUrl.trim() });
      if (!res.ok) {
        toast.error(res.error === "validation" ? t("invalidUrl") : te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      if (res.data?.telegramError) toast.error(t("registerFailed", { error: res.data.telegramError }));
      else toast.success(t("registerDone"));
    });
  }

  function remove() {
    startTransition(async () => {
      const res = await removeWebhook();
      if (!res.ok) {
        toast.error(te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      if (res.data?.telegramError) toast.error(res.data.telegramError);
      else toast.success(t("deleteDone"));
    });
  }

  const hasWebhook = webhook?.ok && webhook.url;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("bot")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {bot === null ? (
            <p className="text-muted-foreground">{t("envMissing")}: TELEGRAM_BOT_TOKEN</p>
          ) : bot.ok ? (
            <>
              <p className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="size-4 text-emerald-500" /> {t("botOk")}
              </p>
              <p>
                {bot.name} · <span className="text-muted-foreground">@{bot.username}</span>
              </p>
            </>
          ) : (
            <p className="flex items-center gap-2 text-destructive">
              <XCircle className="size-4" /> {t("botError")}: {bot.error}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t("webhook")}</CardTitle>
          <Button variant="ghost" size="sm" onClick={() => router.refresh()}>
            <RefreshCw /> {t("refresh")}
          </Button>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {webhook === null ? (
            <p className="text-muted-foreground">—</p>
          ) : !webhook.ok ? (
            <p className="text-destructive">{webhook.error}</p>
          ) : (
            <dl className="space-y-1.5">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t("webhookUrl")}</dt>
                <dd className="truncate font-mono text-xs">{webhook.url || t("webhookNone")}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t("pending")}</dt>
                <dd className="font-medium">{webhook.pending}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t("lastError")}</dt>
                <dd className={webhook.lastError ? "text-right text-destructive" : "text-muted-foreground"}>{webhook.lastError ?? t("noError")}</dd>
              </div>
            </dl>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardDescription>{t("baseUrlHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="base-url">{t("baseUrl")}</Label>
            <Input id="base-url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://oqucrm.vercel.app" inputMode="url" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={register} disabled={pending || !baseUrl.trim() || bot === null}>
              {pending && <Loader2 className="animate-spin" />} {t("register")}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="destructive" disabled={pending || !hasWebhook} />}>{t("delete")}</AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("deleteConfirm")}</AlertDialogTitle>
                  <AlertDialogDescription>{t("deleteConfirmText")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={remove}>
                    {tc("delete")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("envTitle")}</CardTitle>
          <CardDescription>{t("docsHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {env.map((e) => (
              <li key={e.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                {e.set ? <CheckCircle2 className="size-4 text-emerald-500" /> : <XCircle className={e.required ? "size-4 text-destructive" : "size-4 text-muted-foreground"} />}
                <code className="font-mono text-xs">{e.name}</code>
                <Badge variant={e.required ? "default" : "outline"}>{e.required ? t("envRequired") : t("envOptional")}</Badge>
                <span className="text-muted-foreground">{e.hint}</span>
                <span className="ml-auto text-xs">{e.set ? t("envSet") : t("envMissing")}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
