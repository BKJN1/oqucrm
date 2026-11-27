"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createTask, updateTask } from "@/app/[locale]/(app)/tasks/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/deals/combobox";
import { OptionSelect } from "@/components/deals/option-select";
import { fromLocalInput, toLocalInput, type Option } from "@/components/deals/types";
import { PRIORITIES, type TaskRow } from "./types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit mode when set. */
  task?: TaskRow;
  /** Only head/admin get the assignee select; managers always assign to themselves. */
  assignees: Option[] | null;
  deals: Option[];
  contacts: Option[];
};

export function TaskFormDialog(props: Props) {
  const t = useTranslations("tasks");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{props.task ? t("editTitle") : t("createTitle")}</DialogTitle>
        </DialogHeader>
        <TaskForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({ task, assignees, deals, contacts, onOpenChange }: Props) {
  const t = useTranslations("tasks");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const tp = useTranslations("enums");
  const [pending, start] = useTransition();

  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [dueAt, setDueAt] = useState(toLocalInput(task?.due_at));
  const [priority, setPriority] = useState<string | null>(task?.priority ?? "medium");
  const [assigneeId, setAssigneeId] = useState<string | null>(task?.assignee_id ?? null);
  const [dealId, setDealId] = useState<string | null>(task?.deal_id ?? null);
  const [contactId, setContactId] = useState<string | null>(task?.contact_id ?? null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(te("validation"));
      return;
    }
    const input = {
      title: title.trim(),
      description: description.trim() || null,
      due_at: fromLocalInput(dueAt),
      priority: (priority ?? "medium") as "low" | "medium" | "high",
      assignee_id: assigneeId,
      deal_id: dealId,
      contact_id: contactId,
    };
    start(async () => {
      const res = task ? await updateTask(task.id, input) : await createTask(input);
      if (!res.ok) {
        toast.error(te(res.error));
        return;
      }
      toast.success(task ? tc("saved") : tc("created"));
      onOpenChange(false);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="task-title">{t("taskTitle")}</Label>
        <Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="task-desc">{t("description")}</Label>
        <Textarea id="task-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="task-due">{t("dueAt")}</Label>
          <Input id="task-due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label>{t("priority")}</Label>
          <OptionSelect
            value={priority}
            onChange={setPriority}
            options={PRIORITIES.map((p) => ({ value: p, label: tp(`priority.${p}`) }))}
          />
        </div>
      </div>
      {assignees && (
        <div className="grid gap-1.5">
          <Label>{t("assignee")}</Label>
          <OptionSelect value={assigneeId} onChange={setAssigneeId} options={assignees} placeholder={t("assigneeMe")} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label>{t("linkedDeal")}</Label>
          <Combobox
            value={dealId}
            onChange={setDealId}
            options={deals}
            placeholder={t("none")}
            searchPlaceholder={t("searchDeal")}
            emptyText={tc("noData")}
            clearLabel={t("none")}
          />
        </div>
        <div className="grid gap-1.5">
          <Label>{t("linkedContact")}</Label>
          <Combobox
            value={contactId}
            onChange={setContactId}
            options={contacts}
            placeholder={t("none")}
            searchPlaceholder={t("searchContact")}
            emptyText={tc("noData")}
            clearLabel={t("none")}
          />
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {tc("cancel")}
        </Button>
        <Button type="submit" disabled={pending || !title.trim()}>
          {task ? tc("save") : tc("create")}
        </Button>
      </DialogFooter>
    </form>
  );
}
