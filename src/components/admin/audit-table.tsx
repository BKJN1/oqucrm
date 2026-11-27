"use client";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { EyeIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type AuditRow = {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
  actor_name: string | null;
};

const actionVariant = (a: string) => (a === "INSERT" ? "default" : a === "DELETE" ? "destructive" : "secondary");

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  const t = useTranslations("admin.audit");
  const tc = useTranslations("common");
  const format = useFormatter();
  const [selected, setSelected] = useState<AuditRow | null>(null);
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "medium" });

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">{t("time")}</TableHead>
            <TableHead>{t("actor")}</TableHead>
            <TableHead>{t("action")}</TableHead>
            <TableHead>{t("entity")}</TableHead>
            <TableHead>{t("entityId")}</TableHead>
            <TableHead className="pr-4 text-right">{tc("details")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">{t("empty")}</TableCell>
            </TableRow>
          )}
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="pl-4 text-muted-foreground">{when(r.created_at)}</TableCell>
              <TableCell>{r.actor_name ?? t("system")}</TableCell>
              <TableCell><Badge variant={actionVariant(r.action)}>{r.action}</Badge></TableCell>
              <TableCell className="font-mono text-xs">{r.entity}</TableCell>
              <TableCell className="max-w-40 truncate font-mono text-xs text-muted-foreground">{r.entity_id}</TableCell>
              <TableCell className="pr-4 text-right">
                <Button variant="ghost" size="icon-sm" title={tc("details")} onClick={() => setSelected(r)}>
                  <EyeIcon />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          {selected && <AuditDetails row={selected} when={when(selected.created_at)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

function AuditDetails({ row, when }: { row: AuditRow; when: string }) {
  const t = useTranslations("admin.audit");
  const d = row.details ?? {};
  const before = (d.before ?? null) as Record<string, unknown> | null;
  const after = (d.after ?? null) as Record<string, unknown> | null;
  const isUpdate = row.action === "UPDATE" && before && after;

  // UPDATE: only the columns whose value changed.
  const changed = isUpdate
    ? Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    : [];

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Badge variant={actionVariant(row.action)}>{row.action}</Badge>
          <span className="font-mono text-sm">{row.entity}</span>
        </DialogTitle>
        <DialogDescription>
          {row.actor_name ?? t("system")} · {when}
        </DialogDescription>
      </DialogHeader>

      {isUpdate ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">{t("changes")}</p>
          {changed.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noChanges")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("field")}</TableHead>
                  <TableHead>{t("before")}</TableHead>
                  <TableHead>{t("after")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {changed.map((k) => (
                  <TableRow key={k}>
                    <TableCell className="font-mono text-xs">{k}</TableCell>
                    <TableCell className="max-w-48 truncate text-xs text-red-600 dark:text-red-400" title={show(before[k])}>{show(before[k])}</TableCell>
                    <TableCell className="max-w-48 truncate text-xs text-green-600 dark:text-green-400" title={show(after[k])}>{show(after[k])}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <p className="text-sm font-medium">{t("rawJson")}</p>
        <pre className="max-h-72 overflow-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(row.details, null, 2)}</pre>
      </div>
    </>
  );
}
