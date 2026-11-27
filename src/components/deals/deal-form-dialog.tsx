"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createDeal, updateDeal } from "@/app/[locale]/(app)/deals/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "./combobox";
import { OptionSelect } from "./option-select";
import { useStageLabel } from "./stage-label";
import { fromLocalInput, toLocalInput, type CourseOption, type DealRow, type Option, type StageRow } from "./types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit mode when set, create mode otherwise. */
  deal?: DealRow;
  stages: StageRow[];
  contacts: Option[];
  courses: CourseOption[];
  /** Only passed for head/admin; managers always own their deals. */
  owners: Option[] | null;
  defaultStageId?: string;
  defaultContactId?: string;
  onSaved?: (id: string) => void;
};

/** Create / edit a deal. The body unmounts when the dialog closes, so the form state resets each time it opens. */
export function DealFormDialog(props: Props) {
  const t = useTranslations("deals");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{props.deal ? t("editTitle") : t("createTitle")}</DialogTitle>
        </DialogHeader>
        <DealForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function DealForm({ deal, stages, contacts, courses, owners, defaultStageId, defaultContactId, onOpenChange, onSaved }: Props) {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const stageLabel = useStageLabel();
  const [pending, start] = useTransition();

  const [contactId, setContactId] = useState<string | null>(deal?.contact_id ?? defaultContactId ?? null);
  const [courseId, setCourseId] = useState<string | null>(deal?.course_id ?? null);
  const [stageId, setStageId] = useState<string | null>(deal?.stage_id ?? defaultStageId ?? stages[0]?.id ?? null);
  const [amount, setAmount] = useState(String(deal?.amount_kzt ?? 0));
  const [trialAt, setTrialAt] = useState(toLocalInput(deal?.trial_at));
  const [ownerId, setOwnerId] = useState<string | null>(deal?.owner_id ?? null);
  const [customTitle, setCustomTitle] = useState<string | null>(deal?.title ?? null);
  const [lostReason, setLostReason] = useState(deal?.lost_reason ?? "");

  // Default title: "<course> — <contact>" until the user types their own.
  const courseName = courses.find((c) => c.value === courseId)?.label;
  const contactName = contacts.find((c) => c.value === contactId)?.label.split(" · ")[0];
  const autoTitle = [courseName, contactName].filter(Boolean).join(" — ");
  const title = customTitle ?? autoTitle;

  const stage = stages.find((s) => s.id === stageId);
  const needsReason = !!stage?.is_lost && stage.id !== deal?.stage_id;

  function pickCourse(id: string | null) {
    setCourseId(id);
    const course = courses.find((c) => c.value === id);
    if (course) setAmount(String(course.price)); // prefill the price, still editable
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!contactId || !stageId || !title.trim()) {
      toast.error(te("validation"));
      return;
    }
    const input = {
      contact_id: contactId,
      course_id: courseId,
      stage_id: stageId,
      owner_id: ownerId,
      title: title.trim(),
      amount_kzt: Math.max(0, Math.round(Number(amount) || 0)),
      trial_at: fromLocalInput(trialAt),
    };
    start(async () => {
      const res = deal ? await updateDeal(deal.id, input, needsReason ? lostReason : undefined) : await createDeal(input);
      if (!res.ok) {
        toast.error(te(res.error));
        return;
      }
      toast.success(deal ? tc("saved") : tc("created"));
      onOpenChange(false);
      onSaved?.(deal?.id ?? (res.data as { id: string }).id);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label>{t("contact")}</Label>
        <Combobox
          value={contactId}
          onChange={setContactId}
          options={contacts}
          placeholder={t("selectContact")}
          searchPlaceholder={t("searchContact")}
          emptyText={t("noContacts")}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label>{t("course")}</Label>
          <OptionSelect value={courseId} onChange={pickCourse} options={courses} placeholder={t("selectCourse")} />
        </div>
        <div className="grid gap-1.5">
          <Label>{t("stage")}</Label>
          <OptionSelect
            value={stageId}
            onChange={setStageId}
            options={stages.map((s) => ({ value: s.id, label: stageLabel(s) }))}
          />
        </div>
      </div>
      {needsReason && (
        <div className="grid gap-1.5">
          <Label htmlFor="deal-lost-reason">{t("lostReason")}</Label>
          <Input id="deal-lost-reason" value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder={t("lostReasonPlaceholder")} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="deal-amount">{t("amount")}</Label>
          <Input id="deal-amount" type="number" min={0} step={1000} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="deal-trial">{t("trialAt")}</Label>
          <Input id="deal-trial" type="datetime-local" value={trialAt} onChange={(e) => setTrialAt(e.target.value)} />
        </div>
      </div>
      {owners && (
        <div className="grid gap-1.5">
          <Label>{t("owner")}</Label>
          <OptionSelect value={ownerId} onChange={setOwnerId} options={owners} placeholder={t("ownerMe")} />
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="deal-title">{t("dealTitle")}</Label>
        <Input id="deal-title" value={title} onChange={(e) => setCustomTitle(e.target.value)} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {tc("cancel")}
        </Button>
        <Button type="submit" disabled={pending || (needsReason && !lostReason.trim())}>
          {deal ? tc("save") : tc("create")}
        </Button>
      </DialogFooter>
    </form>
  );
}
