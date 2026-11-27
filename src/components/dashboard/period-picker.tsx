"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PRESETS = ["7d", "30d", "month"] as const;

/** Period selector. State lives in the URL (?range=7d|30d|month|custom&from=&to=), so the page stays a server component. */
export function PeriodPicker({ range, from, to }: { range: string; from: string; to: string }) {
  const t = useTranslations("dashboard.period");
  const router = useRouter();
  const [custom, setCustom] = useState({ from, to });

  function applyCustom(e: FormEvent) {
    e.preventDefault();
    if (custom.from && custom.to) router.push(`/dashboard?range=custom&from=${custom.from}&to=${custom.to}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-lg border p-0.5">
        {PRESETS.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={range === p ? "secondary" : "ghost"}
            nativeButton={false}
            render={<Link href={`/dashboard?range=${p}`} />}
          >
            {t(p)}
          </Button>
        ))}
      </div>
      <form onSubmit={applyCustom} className="flex items-center gap-1.5">
        <Input type="date" className="w-36" aria-label={t("from")} value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} required />
        <span className="text-muted-foreground">–</span>
        <Input type="date" className="w-36" aria-label={t("to")} value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} required />
        <Button type="submit" size="sm" variant={range === "custom" ? "secondary" : "outline"}>
          {t("apply")}
        </Button>
      </form>
    </div>
  );
}
