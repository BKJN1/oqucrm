"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { importContactsCsv, type ImportReport } from "@/app/[locale]/(app)/contacts/actions";

/** Upload a .csv (full_name,phone,email,source,status) and show how many rows were imported. */
export function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("contacts.import");
  const te = useTranslations("errors");
  const [pending, startTransition] = useTransition();
  const [report, setReport] = useState<ImportReport | null>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await importContactsCsv(data);
      if (res.ok && res.data) {
        setReport(res.data);
        if (res.data.inserted > 0) toast.success(t("done", { count: res.data.inserted }));
      } else {
        toast.error(res.ok ? te("unknown") : res.error === "validation" ? t("badFile") : te(res.error));
      }
    });
  }

  function handleOpenChange(next: boolean) {
    if (!next) setReport(null);
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("hint")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Input type="file" name="file" accept=".csv,text/csv" required />
          <p className="rounded-md bg-muted p-2 font-mono text-xs">full_name,phone,email,source,status</p>
          {report && (
            <div className="grid gap-2 text-sm">
              <p className="font-medium">{t("done", { count: report.inserted })}</p>
              {report.errors.length > 0 && (
                <>
                  <p className="text-destructive">{t("skipped", { count: report.errors.length })}</p>
                  <ul className="max-h-32 overflow-y-auto rounded-md border p-2 text-xs">
                    {report.errors.map((err) => (
                      <li key={err.line}>{t("lineError", { line: err.line, error: t(`errors.${err.error}`) })}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              {t("close")}
            </Button>
            <Button type="submit" disabled={pending}>
              {t("upload")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
