"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "./option-select";
import { SOURCES, STATUSES, type OwnerRow, type TagRow } from "./constants";

const ALL = "all";

/** Search box + filters. State lives in the URL (?q=&status=&source=&owner=&tag=), so the server page does the querying. */
export function ContactsFilters({ owners, tags, showOwner }: { owners: OwnerRow[]; tags: TagRow[]; showOwner: boolean }) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const ts = useTranslations("enums.source");
  const tst = useTranslations("enums.contactStatus");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);

  function update(changes: Record<string, string>) {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value && value !== ALL) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page"); // any filter change goes back to page 1
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  const hasFilters = ["q", "status", "source", "owner", "tag"].some((k) => searchParams.get(k));
  const allOption = (label: string) => ({ value: ALL, label });
  const current = (key: string) => searchParams.get(key) ?? ALL;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <form
        className="relative w-full sm:w-72"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: inputRef.current?.value.trim() ?? "" });
        }}
      >
        <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
        <Input
          key={searchParams.get("q") ?? ""}
          ref={inputRef}
          defaultValue={searchParams.get("q") ?? ""}
          placeholder={t("searchPlaceholder")}
          className="pl-8"
        />
      </form>
      <OptionSelect
        className="w-40"
        value={current("status")}
        onValueChange={(v) => update({ status: v })}
        options={[allOption(`${tc("status")}: ${tc("all")}`), ...STATUSES.map((s) => ({ value: s, label: tst(s) }))]}
      />
      <OptionSelect
        className="w-40"
        value={current("source")}
        onValueChange={(v) => update({ source: v })}
        options={[allOption(`${t("fields.source")}: ${tc("all")}`), ...SOURCES.map((s) => ({ value: s, label: ts(s) }))]}
      />
      {showOwner && (
        <OptionSelect
          className="w-44"
          value={current("owner")}
          onValueChange={(v) => update({ owner: v })}
          options={[allOption(`${tc("owner")}: ${tc("all")}`), ...owners.map((o) => ({ value: o.id, label: o.full_name }))]}
        />
      )}
      <OptionSelect
        className="w-40"
        value={current("tag")}
        onValueChange={(v) => update({ tag: v })}
        options={[allOption(`${t("tag")}: ${tc("all")}`), ...tags.map((tag) => ({ value: tag.id, label: tag.name }))]}
      />
      {hasFilters && (
        <Button variant="ghost" onClick={() => router.replace(pathname)}>
          <X /> {t("reset")}
        </Button>
      )}
    </div>
  );
}
