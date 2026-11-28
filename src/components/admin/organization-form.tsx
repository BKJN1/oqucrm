"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateOrganization } from "@/app/[locale]/(app)/admin/organization/actions";
import { SimpleSelect } from "./simple-select";
import { useAdminAction } from "./use-admin-action";

export type OrgData = {
  name: string;
  slug: string;
  default_locale: "en" | "ru" | "kk";
  telegram_bot_username: string | null;
  ai_profile: string | null;
  payment_details: string | null;
};

export function OrganizationForm({ org }: { org: OrgData }) {
  const t = useTranslations("admin.organization");
  const tc = useTranslations("common");
  const tl = useTranslations("enums.language");
  const { run, pending } = useAdminAction();
  const [form, setForm] = useState({
    name: org.name,
    slug: org.slug,
    defaultLocale: org.default_locale,
    telegramBotUsername: org.telegram_bot_username ?? "",
    aiProfile: org.ai_profile ?? "",
    paymentDetails: org.payment_details ?? "",
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateOrganization(form), tc("saved"));
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>{t("cardTitle")}</CardTitle>
          <CardDescription>{t("cardText")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="org-name">{tc("name")}</Label>
              <Input id="org-name" required minLength={2} value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="org-slug">{t("slug")}</Label>
              <Input id="org-slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} />
              <p className="text-xs text-muted-foreground">{t("slugHint")}</p>
            </div>
            <div className="grid gap-1.5">
              <Label>{t("defaultLocale")}</Label>
              <SimpleSelect
                value={form.defaultLocale}
                onChange={(v) => set("defaultLocale", v as OrgData["default_locale"])}
                options={(["en", "ru", "kk"] as const).map((l) => ({ value: l, label: tl(l) }))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="org-bot">{t("botUsername")}</Label>
              <Input id="org-bot" placeholder="my_center_bot" value={form.telegramBotUsername} onChange={(e) => set("telegramBotUsername", e.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="org-ai">{t("aiProfile")}</Label>
            <Textarea id="org-ai" rows={10} maxLength={5000} placeholder={t("aiProfilePlaceholder")} value={form.aiProfile} onChange={(e) => set("aiProfile", e.target.value)} />
            <p className="text-xs text-muted-foreground">{t("aiProfileHint")}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="org-pay">{t("paymentDetails")}</Label>
            <Textarea id="org-pay" rows={3} maxLength={500} placeholder={t("paymentDetailsPlaceholder")} value={form.paymentDetails} onChange={(e) => set("paymentDetails", e.target.value)} />
            <p className="text-xs text-muted-foreground">{t("paymentDetailsHint")}</p>
          </div>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={pending}>{tc("save")}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
