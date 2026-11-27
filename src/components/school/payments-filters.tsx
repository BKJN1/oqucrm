"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePathname, useRouter } from "@/i18n/navigation";
import { SimpleSelect } from "./simple-select";

const ALL = "all";

/** Filter bar: writes the filters into the URL (the page is a Server Component that reads them). */
export function PaymentsFilters({
  initial,
  groups,
  exportHref,
}: {
  initial: { from?: string; to?: string; method?: string; group?: string };
  groups: { id: string; name: string }[];
  exportHref: string;
}) {
  const t = useTranslations("payments");
  const tenum = useTranslations("enums.paymentMethod");
  const router = useRouter();
  const pathname = usePathname();

  const [from, setFrom] = useState(initial.from ?? "");
  const [to, setTo] = useState(initial.to ?? "");
  const [method, setMethod] = useState(initial.method ?? ALL);
  const [group, setGroup] = useState(initial.group ?? ALL);

  function apply(e?: React.FormEvent) {
    e?.preventDefault();
    const sp = new URLSearchParams();
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    if (method !== ALL) sp.set("method", method);
    if (group !== ALL) sp.set("group", group);
    const qs = sp.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function reset() {
    setFrom("");
    setTo("");
    setMethod(ALL);
    setGroup(ALL);
    router.push(pathname);
  }

  return (
    <form onSubmit={apply} className="mb-4 flex flex-wrap items-end gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="f-from">{t("filters.from")}</Label>
        <Input id="f-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="f-to">{t("filters.to")}</Label>
        <Input id="f-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
      </div>
      <div className="grid gap-1.5">
        <Label>{t("filters.method")}</Label>
        <SimpleSelect
          className="w-40"
          value={method}
          onValueChange={setMethod}
          options={[
            { value: ALL, label: t("filters.allMethods") },
            ...(["kaspi", "cash", "card", "transfer"] as const).map((m) => ({ value: m, label: tenum(m) })),
          ]}
        />
      </div>
      <div className="grid gap-1.5">
        <Label>{t("filters.group")}</Label>
        <SimpleSelect
          className="w-48"
          value={group}
          onValueChange={setGroup}
          options={[{ value: ALL, label: t("filters.allGroups") }, ...groups.map((g) => ({ value: g.id, label: g.name }))]}
        />
      </div>
      <Button type="submit">{t("filters.apply")}</Button>
      <Button type="button" variant="ghost" onClick={reset}>
        {t("filters.reset")}
      </Button>
      {/* Plain link: the route handler returns a file for the same filters. */}
      <Button type="button" variant="outline" className="ml-auto" nativeButton={false} render={<a href={exportHref} download />}>
        <DownloadIcon /> {t("export")}
      </Button>
    </form>
  );
}
