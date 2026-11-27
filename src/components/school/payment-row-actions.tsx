"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deletePayment } from "@/app/[locale]/(app)/payments/actions";
import { ConfirmDialog } from "./confirm-dialog";
import { PaymentDialog, type PaymentEditRow } from "./payment-dialog";

/** Edit (head/admin) and delete (admin) buttons for one payment row. */
export function PaymentRowActions({ payment, canEdit, canDelete }: { payment: PaymentEditRow; canEdit: boolean; canDelete: boolean }) {
  const t = useTranslations("payments");
  const te = useTranslations("errors");
  const [pending, start] = useTransition();

  function remove() {
    start(async () => {
      const res = await deletePayment(payment.id);
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(t("deleted"));
    });
  }

  return (
    <div className="flex justify-end gap-0.5">
      {canEdit && (
        <PaymentDialog
          payment={payment}
          trigger={
            <Button variant="ghost" size="icon-sm" title={t("edit")} aria-label={t("edit")}>
              <PencilIcon />
            </Button>
          }
        />
      )}
      {canDelete && (
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="icon-sm" title={t("deleteTitle")} aria-label={t("deleteTitle")}>
              <Trash2Icon className="text-destructive" />
            </Button>
          }
          title={t("deleteTitle")}
          description={t("deleteText")}
          pending={pending}
          onConfirm={remove}
        />
      )}
    </div>
  );
}
