"use client";

import { useMemo, useState, useTransition } from "react";
import { AlarmClockPlusIcon, CheckCheckIcon, CheckCircle2Icon, CircleIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  bulkCompleteTasks,
  bulkDeleteTasks,
  deleteTask,
  snoozeTask,
  toggleTask,
} from "@/app/[locale]/(app)/tasks/actions";
import { Link } from "@/i18n/navigation";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Option } from "@/components/deals/types";
import { cn } from "@/lib/utils";
import { TaskFormDialog } from "./task-form-dialog";
import { isOverdue, type TaskRow } from "./types";

type Tab = "mine" | "all" | "overdue" | "done";
const PRIORITY_VARIANT = { high: "destructive", medium: "secondary", low: "outline" } as const;

export function TasksView({
  tasks,
  userId,
  canSeeAll,
  assignees,
  deals,
  contacts,
  nowMs,
}: {
  tasks: TaskRow[];
  userId: string;
  canSeeAll: boolean;
  assignees: Option[] | null;
  deals: Option[];
  contacts: Option[];
  nowMs: number;
}) {
  const t = useTranslations("tasks");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const tp = useTranslations("enums");
  const format = useFormatter();
  const [, start] = useTransition();

  const [tab, setTab] = useState<Tab>("mine");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TaskRow | undefined>();
  const [deleting, setDeleting] = useState<TaskRow | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const filters: Record<Tab, (x: TaskRow) => boolean> = {
    mine: (x) => x.assignee_id === userId && !x.done,
    all: () => true,
    overdue: (x) => isOverdue(x, nowMs) && (canSeeAll || x.assignee_id === userId),
    done: (x) => x.done,
  };
  const counts = {
    mine: tasks.filter(filters.mine).length,
    all: tasks.length,
    overdue: tasks.filter(filters.overdue).length,
    done: tasks.filter(filters.done).length,
  };

  const rows = useMemo(() => {
    const list = tasks.filter(filters[tab]);
    // open tasks by due date (no date last); done tasks newest first
    return list.sort((a, b) => {
      if (tab === "done") return (b.done_at ?? "").localeCompare(a.done_at ?? "");
      const da = a.due_at ? new Date(a.due_at).getTime() : Infinity;
      const db = b.due_at ? new Date(b.due_at).getTime() : Infinity;
      return da - db;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, tab, userId, nowMs]);

  const selectedIds = rows.filter((r) => selected.has(r.id)).map((r) => r.id);
  const allSelected = rows.length > 0 && selectedIds.length === rows.length;

  /** Run a server action, toast the outcome. */
  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okMessage?: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(te(res.error ?? "unknown"));
        return;
      }
      if (okMessage) toast.success(okMessage);
      after?.();
    });
  }

  function toggleSelect(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const tabLabel = (key: Tab, label: string) => (
    <TabsTrigger value={key}>
      {label}
      <span className="text-xs text-muted-foreground tabular-nums">{counts[key]}</span>
    </TabsTrigger>
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as Tab);
            setSelected(new Set());
          }}
        >
          <TabsList>
            {tabLabel("mine", t("tabMine"))}
            {canSeeAll && tabLabel("all", t("tabAll"))}
            {tabLabel("overdue", t("tabOverdue"))}
            {tabLabel("done", t("tabDone"))}
          </TabsList>
        </Tabs>
        <Button
          onClick={() => {
            setEditing(undefined);
            setFormOpen(true);
          }}
        >
          <PlusIcon />
          {t("newTask")}
        </Button>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2 text-sm">
          <span className="px-1 font-medium">{t("selectedCount", { count: selectedIds.length })}</span>
          <Button
            size="sm"
            onClick={() => run(() => bulkCompleteTasks(selectedIds), t("completedCount", { count: selectedIds.length }), () => setSelected(new Set()))}
          >
            <CheckCheckIcon />
            {t("completeSelected")}
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setBulkDeleteOpen(true)}>
            <Trash2Icon />
            {tc("delete")}
          </Button>
        </div>
      )}

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={(on) => setSelected(on ? new Set(rows.map((r) => r.id)) : new Set())}
                  aria-label={t("selectAll")}
                />
              </TableHead>
              <TableHead>{t("taskTitle")}</TableHead>
              <TableHead>{t("dueAt")}</TableHead>
              <TableHead>{t("priority")}</TableHead>
              <TableHead>{t("linked")}</TableHead>
              <TableHead>{t("assignee")}</TableHead>
              <TableHead className="text-right">{tc("actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  {t("empty")}
                </TableCell>
              </TableRow>
            )}
            {rows.map((task) => {
              const overdue = isOverdue(task, nowMs);
              return (
                <TableRow key={task.id} data-state={selected.has(task.id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox checked={selected.has(task.id)} onCheckedChange={(on) => toggleSelect(task.id, !!on)} aria-label={task.title} />
                  </TableCell>
                  <TableCell className="max-w-72">
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
                        aria-label={task.done ? t("markUndone") : t("markDone")}
                        title={task.done ? t("markUndone") : t("markDone")}
                        onClick={() => run(() => toggleTask(task.id, !task.done))}
                      >
                        {task.done ? <CheckCircle2Icon className="size-5 text-green-600" /> : <CircleIcon className="size-5" />}
                      </button>
                      <div className="min-w-0">
                        <div className={cn("truncate font-medium", task.done && "text-muted-foreground line-through")}>{task.title}</div>
                        {task.description && <div className="truncate text-xs text-muted-foreground">{task.description}</div>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className={cn("whitespace-nowrap", overdue && "font-medium text-destructive")}>
                    {task.due_at ? format.dateTime(new Date(task.due_at), { dateStyle: "medium", timeStyle: "short" }) : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={PRIORITY_VARIANT[task.priority]}>{tp(`priority.${task.priority}`)}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col text-sm">
                      {task.deal && (
                        <Link href={`/deals/${task.deal.id}`} className="truncate hover:underline">
                          {task.deal.title}
                        </Link>
                      )}
                      {task.contact && (
                        <Link href={`/contacts/${task.contact.id}`} className="truncate text-muted-foreground hover:underline">
                          {task.contact.full_name}
                        </Link>
                      )}
                      {!task.deal && !task.contact && "—"}
                    </div>
                  </TableCell>
                  <TableCell>{task.assignee?.full_name ?? "—"}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {!task.done && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title={t("snooze")}
                          aria-label={t("snooze")}
                          onClick={() => run(() => snoozeTask(task.id), t("snoozed"))}
                        >
                          <AlarmClockPlusIcon />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title={tc("edit")}
                        aria-label={tc("edit")}
                        onClick={() => {
                          setEditing(task);
                          setFormOpen(true);
                        }}
                      >
                        <PencilIcon />
                      </Button>
                      <Button variant="ghost" size="icon-sm" title={tc("delete")} aria-label={tc("delete")} onClick={() => setDeleting(task)}>
                        <Trash2Icon />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <TaskFormDialog open={formOpen} onOpenChange={setFormOpen} task={editing} assignees={assignees} deals={deals} contacts={contacts} />

      {/* single delete */}
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tc("confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>{deleting?.title}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const id = deleting!.id;
                setDeleting(null);
                run(() => deleteTask(id), tc("deleted"));
              }}
            >
              {tc("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* bulk delete */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteManyTitle", { count: selectedIds.length })}</AlertDialogTitle>
            <AlertDialogDescription>{tc("confirmDeleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setBulkDeleteOpen(false);
                run(() => bulkDeleteTasks(selectedIds), tc("deleted"), () => setSelected(new Set()));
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
