"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/client";
import { updateLocale, updateProfile } from "@/app/[locale]/(app)/settings/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Name + phone form -> updateProfile server action. */
export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateProfile({ fullName: String(form.get("fullName")), phone: String(form.get("phone")) });
      if (res.ok) {
        setErrors({});
        toast.success(tc("saved"));
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(te(res.error));
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="fullName">{t("fullName")}</Label>
        <Input id="fullName" name="fullName" defaultValue={fullName} required aria-invalid={!!errors.fullName} />
        {errors.fullName && <p className="text-xs text-destructive">{te("tooShort")}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="phone">{tc("phone")}</Label>
        <Input id="phone" name="phone" type="tel" defaultValue={phone} placeholder="+7 7XX XXX XX XX" />
      </div>
      <Button type="submit" disabled={pending}>
        {tc("save")}
      </Button>
    </form>
  );
}

/** Preferred language: saves profiles.locale, then reloads the same page in that locale. */
export function LanguageSelect() {
  const locale = useLocale();
  const t = useTranslations("enums.language");
  const te = useTranslations("errors");
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const [pending, startTransition] = useTransition();
  const items = routing.locales.map((l) => ({ value: l, label: t(l) }));

  function change(next: Locale) {
    startTransition(async () => {
      const res = await updateLocale(next);
      if (!res.ok) {
        toast.error(te(res.error));
        return;
      }
      // @ts-expect-error -- pathname + params always match the current route
      router.replace({ pathname, params }, { locale: next });
    });
  }

  return (
    <Select items={items} value={locale} onValueChange={(v) => v && change(v as Locale)} disabled={pending}>
      <SelectTrigger className="w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Change password directly with Supabase Auth (the user is already signed in). */
export function PasswordForm() {
  const t = useTranslations("settings");
  const te = useTranslations("errors");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const password = String(form.get("password"));
    if (password.length < 8) return setError(t("passwordTooShort"));
    if (password !== String(form.get("confirm"))) return setError(t("passwordMismatch"));
    setError(null);
    startTransition(async () => {
      const { error: authError } = await createClient().auth.updateUser({ password });
      if (authError) {
        setError(authError.message || te("unknown"));
        return;
      }
      formEl.reset();
      toast.success(t("passwordChanged"));
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="password">{t("newPassword")}</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm">{t("confirmPassword")}</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending}>
        {t("changePassword")}
      </Button>
    </form>
  );
}
