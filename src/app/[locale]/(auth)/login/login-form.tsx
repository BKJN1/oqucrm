"use client";

import { useActionState, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login } from "../actions";

const DEMO = [
  { email: "admin@oqu.kz", role: "roleAdmin" },
  { email: "head@oqu.kz", role: "roleHead" },
  { email: "aliya@oqu.kz", role: "roleManager" },
] as const;

export function LoginForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState(login, undefined);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input ref={emailRef} id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">{t("password")}</Label>
        <Input ref={passRef} id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state?.error && (
        <p className="text-sm text-destructive">
          {state.error === "pendingActivation" ? t("pendingActivation") : t("invalidCredentials")}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {t("signIn")}
      </Button>

      <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
        <p className="mb-2 font-medium">{t("demoAccounts")}</p>
        <div className="flex flex-wrap gap-2">
          {DEMO.map((d) => (
            <Button
              key={d.email}
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                if (emailRef.current) emailRef.current.value = d.email;
                if (passRef.current) passRef.current.value = "demo1234";
              }}
            >
              {t(d.role)}
            </Button>
          ))}
        </div>
      </div>
    </form>
  );
}
