"use client";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { SimpleSelect } from "./simple-select";

const ALL = "all";
// Tables that have the audit trigger (see core migration).
export const AUDIT_ENTITIES = [
  "contacts", "deals", "tasks", "courses", "pipeline_stages", "profiles", "groups",
  "group_members", "payments", "tags", "message_templates", "notes", "organizations",
];
const ACTIONS = ["INSERT", "UPDATE", "DELETE"];

/** Entity / action filters. State lives in the URL (?entity=&action=) so the server page does the querying. */
export function AuditFilters() {
  const t = useTranslations("admin.audit");
  const tc = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const entity = sp.get("entity") ?? ALL;
  const action = sp.get("action") ?? ALL;

  function update(key: "entity" | "action", value: string) {
    const next = new URLSearchParams(sp.toString());
    if (value === ALL) next.delete(key);
    else next.set(key, value);
    next.delete("page"); // filters change -> back to page 1
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SimpleSelect
        className="w-48"
        value={entity}
        onChange={(v) => update("entity", v)}
        options={[{ value: ALL, label: `${t("entity")}: ${tc("all")}` }, ...AUDIT_ENTITIES.map((e) => ({ value: e, label: e }))]}
      />
      <SimpleSelect
        className="w-44"
        value={action}
        onChange={(v) => update("action", v)}
        options={[{ value: ALL, label: `${t("action")}: ${tc("all")}` }, ...ACTIONS.map((a) => ({ value: a, label: a }))]}
      />
      {(entity !== ALL || action !== ALL) && (
        <Button variant="ghost" size="sm" onClick={() => router.push(pathname)}>
          <XIcon /> {t("reset")}
        </Button>
      )}
    </div>
  );
}
