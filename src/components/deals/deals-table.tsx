"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, Trash2Icon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { bulkChangeStage, bulkDeleteDeals } from "@/app/[locale]/(app)/deals/actions";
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
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useMoney } from "./deal-card";
import { LostReasonDialog } from "./lost-reason-dialog";
import { OptionSelect } from "./option-select";
import { useStageLabel } from "./stage-label";
import { daysSince, stageDotClass, type DealRow, type Option, type StageRow } from "./types";

type SortKey = "title" | "contact" | "course" | "stage" | "amount" | "trial" | "created" | "days";
const ALL = "all";

export function DealsTable({
  deals,
  stages,
  courses,
  owners,
  canDelete,
  nowMs,
}: {
  deals: DealRow[];
  stages: StageRow[];
  courses: Option[];
  /** Owner filter is only offered to head/admin. */
  owners: Option[] | null;
  canDelete: boolean;
  nowMs: number;
}) {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const format = useFormatter();
  const money = useMoney();
  const stageLabel = useStageLabel();
  const [pending, start] = useTransition();

  // filters
  const [owner, setOwner] = useState<string | null>(ALL);
  const [course, setCourse] = useState<string | null>(ALL);
  const [stage, setStage] = useState<string | null>(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  // sorting + selection
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "created", dir: -1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStage, setBulkStage] = useState<string | null>(null);
  const [lostOpen, setLostOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const stageById = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);

  const rows = useMemo(() => {
    const fromMs = from ? new Date(`${from}T00:00:00`).getTime() : null;
    const toMs = to ? new Date(`${to}T23:59:59`).getTime() : null;
    const filtered = deals.filter((d) => {
      if (owner !== ALL && d.owner_id !== owner) return false;
      if (course !== ALL && d.course_id !== course) return false;
      if (stage !== ALL && d.stage_id !== stage) return false;
      const created = new Date(d.created_at).getTime();
      if (fromMs !== null && created < fromMs) return false;
      if (toMs !== null && created > toMs) return false;
      return true;
    });
    const value = (d: DealRow): string | number => {
      switch (sort.key) {
        case "title": return d.title.toLowerCase();
        case "contact": return (d.contact?.full_name ?? "").toLowerCase();
        case "course": return (d.course?.name ?? "").toLowerCase();
        case "stage": return stageById.get(d.stage_id)?.position ?? 0;
        case "amount": return d.amount_kzt;
        case "trial": return d.trial_at ? new Date(d.trial_at).getTime() : 0;
        case "created": return new Date(d.created_at).getTime();
        case "days": return new Date(d.stage_changed_at).getTime();
      }
    };
    return filtered.sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir * (sort.key === "days" ? -1 : 1);
    });
  }, [deals, owner, course, stage, from, to, sort, stageById]);

  const allSelected = rows.length > 0 && rows.every((d) => selected.has(d.id));
  const selectedIds = [...selected].filter((id) => deals.some((d) => d.id === id));

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  }

  function toggleOne(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function moveSelected(reason?: string) {
    if (!bulkStage) return;
    start(async () => {
      const res = await bulkChangeStage(selectedIds, bulkStage, reason);
      if (!res.ok) {
        toast.error(te(res.error));
        return;
      }
      toast.success(t("movedCount", { count: selectedIds.length }));
      setSelected(new Set());
      setBulkStage(null);
      setLostOpen(false);
    });
  }

  function removeSelected() {
    start(async () => {
      const res = await bulkDeleteDeals(selectedIds);
      setDeleteOpen(false);
      if (!res.ok) {
        toast.error(te(res.error));
        return;
      }
      toast.success(tc("deleted"));
      setSelected(new Set());
    });
  }

  const head = (key: SortKey, label: string, className?: string) => (
    <TableHead className={className}>
      <button type="button" onClick={() => toggleSort(key)} className="inline-flex items-center gap-1 hover:text-foreground">
        {label}
        {sort.key === key ? (
          sort.dir === 1 ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />
        ) : (
          <ArrowUpDownIcon className="size-3.5 opacity-40" />
        )}
      </button>
    </TableHead>
  );

  const filtersActive = owner !== ALL || course !== ALL || stage !== ALL || from || to;

  return (
    <div className="grid gap-3">
      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        {owners && (
          <div className="w-44">
            <OptionSelect
              value={owner}
              onChange={setOwner}
              options={[{ value: ALL, label: t("allOwners") }, ...owners]}
            />
          </div>
        )}
        <div className="w-44">
          <OptionSelect value={course} onChange={setCourse} options={[{ value: ALL, label: t("allCourses") }, ...courses]} />
        </div>
        <div className="w-44">
          <OptionSelect
            value={stage}
            onChange={setStage}
            options={[{ value: ALL, label: t("allStages") }, ...stages.map((s) => ({ value: s.id, label: stageLabel(s) }))]}
          />
        </div>
        <label className="grid gap-1 text-xs text-muted-foreground">
          {t("createdFrom")}
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          {t("createdTo")}
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        </label>
        {filtersActive && (
          <Button
            variant="ghost"
            onClick={() => {
              setOwner(ALL);
              setCourse(ALL);
              setStage(ALL);
              setFrom("");
              setTo("");
            }}
          >
            {t("resetFilters")}
          </Button>
        )}
      </div>

      {/* Bulk bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2 text-sm">
          <span className="px-1 font-medium">{t("selectedCount", { count: selectedIds.length })}</span>
          <div className="w-48">
            <OptionSelect
              value={bulkStage}
              onChange={setBulkStage}
              placeholder={t("moveTo")}
              options={stages.map((s) => ({ value: s.id, label: stageLabel(s) }))}
            />
          </div>
          <Button
            size="sm"
            disabled={!bulkStage || pending}
            onClick={() => (stageById.get(bulkStage!)?.is_lost ? setLostOpen(true) : moveSelected())}
          >
            {t("move")}
          </Button>
          {canDelete && (
            <Button size="sm" variant="destructive" disabled={pending} onClick={() => setDeleteOpen(true)}>
              <Trash2Icon />
              {tc("delete")}
            </Button>
          )}
        </div>
      )}

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={(on) => setSelected(on ? new Set(rows.map((d) => d.id)) : new Set())}
                  aria-label={t("selectAll")}
                />
              </TableHead>
              {head("title", t("dealTitle"))}
              {head("contact", t("contact"))}
              {head("course", t("course"))}
              {head("stage", t("stage"))}
              {head("amount", t("amount"), "text-right")}
              {head("trial", t("trialAt"))}
              <TableHead>{t("owner")}</TableHead>
              {head("days", t("daysInStage"), "text-right")}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                  {tc("noData")}
                </TableCell>
              </TableRow>
            )}
            {rows.map((d) => {
              const st = stageById.get(d.stage_id);
              return (
                <TableRow key={d.id} data-state={selected.has(d.id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox checked={selected.has(d.id)} onCheckedChange={(on) => toggleOne(d.id, !!on)} aria-label={d.title} />
                  </TableCell>
                  <TableCell className="max-w-64 truncate font-medium">
                    <Link href={`/deals/${d.id}`} className="hover:underline">
                      {d.title}
                    </Link>
                  </TableCell>
                  <TableCell>{d.contact?.full_name ?? "—"}</TableCell>
                  <TableCell>{d.course?.name ?? "—"}</TableCell>
                  <TableCell>
                    {st && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("size-2 rounded-full", stageDotClass(st.color))} />
                        {stageLabel(st)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money(d.amount_kzt)}</TableCell>
                  <TableCell>
                    {d.trial_at ? format.dateTime(new Date(d.trial_at), { dateStyle: "medium", timeStyle: "short" }) : "—"}
                  </TableCell>
                  <TableCell>{d.owner?.full_name ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{t("days", { count: daysSince(d.stage_changed_at, nowMs) })}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <LostReasonDialog open={lostOpen} onOpenChange={setLostOpen} onConfirm={moveSelected} pending={pending} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteManyTitle", { count: selectedIds.length })}</AlertDialogTitle>
            <AlertDialogDescription>{tc("confirmDeleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={removeSelected} disabled={pending}>
              {tc("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
