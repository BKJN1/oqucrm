"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bulkAddTag, bulkAssignOwner, bulkChangeStatus, bulkDeleteContacts } from "@/app/[locale]/(app)/contacts/actions";
import { ConfirmDialog } from "./confirm-dialog";
import { OptionSelect } from "./option-select";
import { STATUSES, type OwnerRow, type Status, type TagRow } from "./constants";

type Props = {
  ids: string[];
  owners: OwnerRow[];
  tags: TagRow[];
  isHead: boolean;
  onClear: () => void;
};

/** Appears above the table when rows are selected. Each select applies its action immediately. */
export function BulkBar({ ids, owners, tags, isHead, onClear }: Props) {
  const t = useTranslations("contacts.bulk");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const tst = useTranslations("enums.contactStatus");
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  /** Run a bulk action, toast the result, clear the selection on success. */
  function run(action: () => Promise<{ ok: boolean; error?: string }>, doneMessage: string) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) {
        toast.success(doneMessage);
        onClear();
      } else {
        toast.error(te(res.error ?? "unknown"));
      }
    });
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2">
      <span className="px-2 text-sm font-medium">{t("selected", { count: ids.length })}</span>
      <OptionSelect
        className="w-44"
        value={null}
        disabled={pending}
        placeholder={t("changeStatus")}
        onValueChange={(v) => run(() => bulkChangeStatus(ids, v as Status), t("statusChanged"))}
        options={STATUSES.map((s) => ({ value: s, label: tst(s) }))}
      />
      {isHead && (
        <OptionSelect
          className="w-44"
          value={null}
          disabled={pending}
          placeholder={t("assignOwner")}
          onValueChange={(v) => run(() => bulkAssignOwner(ids, v), t("ownerAssigned"))}
          options={owners.map((o) => ({ value: o.id, label: o.full_name }))}
        />
      )}
      {tags.length > 0 && (
        <OptionSelect
          className="w-40"
          value={null}
          disabled={pending}
          placeholder={t("addTag")}
          onValueChange={(v) => run(() => bulkAddTag(ids, v), t("tagAdded"))}
          options={tags.map((tag) => ({ value: tag.id, label: tag.name }))}
        />
      )}
      {isHead && (
        <Button variant="destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
          <Trash2 /> {tc("delete")}
        </Button>
      )}
      <Button variant="ghost" className="ml-auto" onClick={onClear}>
        <X /> {t("clear")}
      </Button>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("confirmDelete", { count: ids.length })}
        pending={pending}
        onConfirm={() => {
          setConfirmDelete(false);
          run(() => bulkDeleteContacts(ids), tc("deleted"));
        }}
      />
    </div>
  );
}
