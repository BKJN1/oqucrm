"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckSquare, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { createContactTask, deleteTask, toggleTaskDone } from "@/app/[locale]/(app)/contacts/detail-actions";
import { ConfirmDialog } from "./confirm-dialog";
import { OptionSelect } from "./option-select";
import { PRIORITIES } from "./constants";

export type TaskRow = {
  id: string;
  title: string;
  due_at: string | null;
  priority: (typeof PRIORITIES)[number];
  done: boolean;
};

/** Tasks tab: quick add a task for this contact, tick it done, delete. */
export function TasksPanel({ contactId, tasks }: { contactId: string; tasks: TaskRow[] }) {
  const t = useTranslations("contacts.tasksTab");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const tp = useTranslations("enums.priority");
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>("medium");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, onOk?: () => void) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) onOk?.();
      else toast.error(te(res.error ?? "unknown"));
    });
  }

  return (
    <div className="grid gap-4">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => createContactTask(contactId, { title, due_at: dueAt, priority }),
            () => {
              toast.success(tc("created"));
              setTitle("");
              setDueAt("");
            },
          );
        }}
      >
        <Input className="min-w-48 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("placeholder")} maxLength={200} />
        <Input className="w-52" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} aria-label={t("due")} />
        <OptionSelect
          className="w-32"
          value={priority}
          onValueChange={(v) => setPriority(v as (typeof PRIORITIES)[number])}
          options={PRIORITIES.map((p) => ({ value: p, label: tp(p) }))}
        />
        <Button type="submit" disabled={pending || !title.trim()}>
          {t("add")}
        </Button>
      </form>

      {tasks.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-10 text-muted-foreground">
          <CheckSquare className="size-6" />
          <p className="text-sm">{t("empty")}</p>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {tasks.map((task) => (
            <li key={task.id} className="flex items-center gap-3 p-3">
              <Checkbox checked={task.done} disabled={pending} onCheckedChange={(checked) => run(() => toggleTaskDone(task.id, checked === true))} aria-label={task.title} />
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-sm font-medium", task.done && "text-muted-foreground line-through")}>{task.title}</p>
                {task.due_at && (
                  <p className="text-xs text-muted-foreground">
                    {t("due")}: {format.dateTime(new Date(task.due_at), { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                )}
              </div>
              <Badge variant={task.priority === "high" ? "destructive" : "secondary"}>{tp(task.priority)}</Badge>
              <Button variant="ghost" size="icon-sm" aria-label={tc("delete")} onClick={() => setDeletingId(task.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={deletingId !== null}
        onOpenChange={(open) => !open && setDeletingId(null)}
        pending={pending}
        onConfirm={() => {
          const id = deletingId;
          if (id) run(() => deleteTask(id), () => {
            toast.success(tc("deleted"));
            setDeletingId(null);
          });
        }}
      />
    </div>
  );
}
