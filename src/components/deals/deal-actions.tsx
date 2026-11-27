"use client";

import { useState, useTransition } from "react";
import { CheckIcon, CopyIcon, PencilIcon, RotateCcwIcon, Trash2Icon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  changeDealStage,
  deleteDeal,
  duplicateDeal,
  markDealLost,
  markDealWon,
  reopenDeal,
} from "@/app/[locale]/(app)/deals/actions";
import { useRouter } from "@/i18n/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DealFormDialog } from "./deal-form-dialog";
import { LostReasonDialog } from "./lost-reason-dialog";
import { OptionSelect } from "./option-select";
import { useStageLabel } from "./stage-label";
import type { CourseOption, DealRow, Option, StageRow } from "./types";

/** Toolbar on the deal detail page: edit, change stage, won / lost / reopen, duplicate, delete. */
export function DealActions({
  deal,
  stages,
  contacts,
  courses,
  owners,
  canDelete,
}: {
  deal: DealRow;
  stages: StageRow[];
  contacts: Option[];
  courses: CourseOption[];
  owners: Option[] | null;
  canDelete: boolean;
}) {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const router = useRouter();
  const stageLabel = useStageLabel();
  const [pending, start] = useTransition();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // null = closed; "button" = "Mark lost" button; otherwise the id of the lost stage picked in the select
  const [lostTarget, setLostTarget] = useState<string | null>(null);

  const stage = stages.find((s) => s.id === deal.stage_id);
  const closed = !!stage && (stage.is_won || stage.is_lost);

  function run(fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, okMessage: string, after?: (data: unknown) => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(te(res.error ?? "unknown"));
        return;
      }
      toast.success(okMessage);
      after?.(res.data);
    });
  }

  function pickStage(id: string | null) {
    if (!id || id === deal.stage_id) return;
    if (stages.find((s) => s.id === id)?.is_lost) setLostTarget(id);
    else run(() => changeDealStage(deal.id, id), t("stageChanged"));
  }

  function confirmLost(reason: string) {
    const target = lostTarget;
    setLostTarget(null);
    if (target === "button") run(() => markDealLost(deal.id, reason), t("markedLost"));
    else if (target) run(() => changeDealStage(deal.id, target, reason), t("stageChanged"));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-52">
        <OptionSelect
          value={deal.stage_id}
          onChange={pickStage}
          options={stages.map((s) => ({ value: s.id, label: stageLabel(s) }))}
          disabled={pending}
        />
      </div>
      {!closed && (
        <>
          <Button variant="outline" disabled={pending} onClick={() => run(() => markDealWon(deal.id), t("markedWon"))}>
            <CheckIcon className="text-green-600" />
            {t("markWon")}
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => setLostTarget("button")}>
            <XIcon className="text-destructive" />
            {t("markLost")}
          </Button>
        </>
      )}
      {closed && (
        <Button variant="outline" disabled={pending} onClick={() => run(() => reopenDeal(deal.id), t("reopened"))}>
          <RotateCcwIcon />
          {t("reopen")}
        </Button>
      )}
      <Button variant="outline" onClick={() => setEditOpen(true)}>
        <PencilIcon />
        {tc("edit")}
      </Button>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => run(() => duplicateDeal(deal.id), t("duplicated"), (d) => router.push(`/deals/${(d as { id: string }).id}`))}
      >
        <CopyIcon />
        {t("duplicate")}
      </Button>
      {canDelete && (
        <Button variant="destructive" disabled={pending} onClick={() => setDeleteOpen(true)}>
          <Trash2Icon />
          {tc("delete")}
        </Button>
      )}

      <DealFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        deal={deal}
        stages={stages}
        contacts={contacts}
        courses={courses}
        owners={owners}
      />
      <LostReasonDialog open={lostTarget !== null} onOpenChange={(o) => !o && setLostTarget(null)} onConfirm={confirmLost} pending={pending} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tc("confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deal.title}. {tc("confirmDeleteText")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setDeleteOpen(false);
                run(() => deleteDeal(deal.id), tc("deleted"), () => router.push("/deals"));
              }}
            >
              {tc("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
