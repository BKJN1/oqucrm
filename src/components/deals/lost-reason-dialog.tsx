"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Asks why a deal was lost. Used by drag&drop to a "lost" stage, by the "Mark lost" button and by the table's bulk move. */
export function LostReasonDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
  pending?: boolean;
}) {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  // The dialog body unmounts when closed, so the typed text resets by itself.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <ReasonForm
          title={t("lostReasonTitle")}
          description={t("lostReasonHint")}
          label={t("lostReason")}
          placeholder={t("lostReasonPlaceholder")}
          cancel={tc("cancel")}
          confirm={t("markLost")}
          pending={pending}
          onCancel={() => onOpenChange(false)}
          onConfirm={onConfirm}
        />
      </DialogContent>
    </Dialog>
  );
}

function ReasonForm({
  title,
  description,
  label,
  placeholder,
  cancel,
  confirm,
  pending,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  label: string;
  placeholder: string;
  cancel: string;
  confirm: string;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim()) onConfirm(reason.trim());
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="lost-reason">{label}</Label>
        <Textarea id="lost-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={placeholder} autoFocus />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          {cancel}
        </Button>
        <Button type="submit" variant="destructive" disabled={pending || !reason.trim()}>
          {confirm}
        </Button>
      </DialogFooter>
    </form>
  );
}
