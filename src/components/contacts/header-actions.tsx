"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Download, Plus, Upload } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ContactFormDialog } from "./contact-form-dialog";
import { ImportDialog } from "./import-dialog";
import type { OwnerRow } from "./constants";

/** Buttons in the page header: New contact, Import CSV, Export CSV (keeps the current filters). */
export function ContactsHeaderActions({ owners, canPickOwner }: { owners: OwnerRow[]; canPickOwner: boolean }) {
  const t = useTranslations("contacts");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);

  // the export route reads the same query string as the list page, minus pagination
  const exportParams = new URLSearchParams(searchParams);
  exportParams.delete("page");

  return (
    <>
      <a href={`/${locale}/contacts/export?${exportParams}`} download className={buttonVariants({ variant: "outline" })}>
        <Download /> {t("export")}
      </a>
      <Button variant="outline" onClick={() => setImporting(true)}>
        <Upload /> {t("import.button")}
      </Button>
      <Button onClick={() => setCreating(true)}>
        <Plus /> {t("new")}
      </Button>
      <ContactFormDialog open={creating} onOpenChange={setCreating} owners={owners} canPickOwner={canPickOwner} />
      <ImportDialog open={importing} onOpenChange={setImporting} />
    </>
  );
}
