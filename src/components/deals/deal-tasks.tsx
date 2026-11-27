"use client";

import { useTransition } from "react";
import { CheckCircle2Icon, CircleIcon, Trash2Icon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { deleteTask, toggleTask } from "@/app/[locale]/(app)/tasks/actions";
import { Button } from "@/components/ui/button";
import { TaskQuickAdd } from "@/components/tasks/task-quick-add";
import { isOverdue, type TaskRow } from "@/components/tasks/types";
import { cn } from "@/lib/utils";

/** Tasks linked to one deal: add (quick add), toggle done, delete. */
export function DealTasks({ dealId, tasks, nowMs }: { dealId: string; tasks: TaskRow[]; nowMs: number }) {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const format = useFormatter();
  const [pending, start] = useTransition();

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okMessage?: string) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(te(res.error ?? "unknown"));
      else if (okMessage) toast.success(okMessage);
    });
  }

  return (
    <div className="grid gap-4">
      <TaskQuickAdd dealId={dealId} />
      {tasks.length === 0 && <p className="text-sm text-muted-foreground">{t("noTasks")}</p>}
      <ul className="grid gap-2">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-center gap-2 rounded-lg border p-2 text-sm">
            <button
              type="button"
              disabled={pending}
              className="shrink-0 text-muted-foreground hover:text-foreground"
              aria-label={task.title}
              onClick={() => run(() => toggleTask(task.id, !task.done))}
            >
              {task.done ? <CheckCircle2Icon className="size-5 text-green-600" /> : <CircleIcon className="size-5" />}
            </button>
            <span className={cn("min-w-0 flex-1 truncate", task.done && "text-muted-foreground line-through")}>{task.title}</span>
            {task.due_at && (
              <span className={cn("text-xs whitespace-nowrap text-muted-foreground", isOverdue(task, nowMs) && "font-medium text-destructive")}>
                {format.dateTime(new Date(task.due_at), { dateStyle: "medium" })}
              </span>
            )}
            <Button variant="ghost" size="icon-xs" aria-label={tc("delete")} disabled={pending} onClick={() => run(() => deleteTask(task.id), tc("deleted"))}>
              <Trash2Icon />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
