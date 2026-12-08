"use client";

import { useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { moveDeal } from "@/app/[locale]/(app)/deals/actions";
import { cn } from "@/lib/utils";
import { DealCardView, useMoney } from "./deal-card";
import { LostReasonDialog } from "./lost-reason-dialog";
import { sortDeals, type DealSort } from "./sort";
import { useStageLabel } from "./stage-label";
import { stageDotClass, type DealRow, type StageRow } from "./types";

type Columns = Record<string, DealRow[]>;

/** Group deals by stage; each column in manual order (the float `position`) or by the chosen sort. */
function group(stages: StageRow[], deals: DealRow[], sort: DealSort): Columns {
  const cols: Columns = {};
  for (const s of stages) cols[s.id] = [];
  for (const d of deals) cols[d.stage_id]?.push(d);
  for (const id in cols) cols[id] = sort.key === "manual" ? cols[id].sort((a, b) => a.position - b.position) : sortDeals(cols[id], sort, stages);
  return cols;
}

/** The column that contains `id` (id can be a card id or the column id itself). */
function findColumn(cols: Columns, id: string | number): string | undefined {
  if (id in cols) return String(id);
  return Object.keys(cols).find((k) => cols[k].some((d) => d.id === id));
}

/** Float position for the card at its current index: midpoint between neighbours. */
function positionFor(list: DealRow[], id: string) {
  const i = list.findIndex((d) => d.id === id);
  const prev = list[i - 1]?.position;
  const next = list[i + 1]?.position;
  if (prev !== undefined && next !== undefined) return (prev + next) / 2;
  if (prev !== undefined) return prev + 1000;
  if (next !== undefined) return next - 1000;
  return 1000;
}

/**
 * Drop target under the pointer: a card if the pointer is over one, otherwise the column itself.
 * closestCorners alone picks the dragged card's own (stale) slot instead of an empty column, so a card
 * could never be moved into a column with no deals. Keyboard dragging has no pointer and falls back to it.
 */
const detectCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args).filter((c) => c.id !== args.active.id);
  if (hits.length === 0) return closestCorners(args);
  const columnIds = new Set(args.droppableContainers.filter((c) => c.data.current?.type === "column").map((c) => c.id));
  return hits.find((c) => !columnIds.has(c.id)) ? hits.filter((c) => !columnIds.has(c.id)) : hits;
};

type PendingLost = { dealId: string; stageId: string; position: number; snapshot: Columns };

export function DealBoard({ stages, deals, nowMs, sort }: { stages: StageRow[]; deals: DealRow[]; nowMs: number; sort: DealSort }) {
  const t = useTranslations("deals");
  const te = useTranslations("errors");
  const money = useMoney();
  const stageLabel = useStageLabel();

  const manual = sort.key === "manual";
  const [columns, setColumns] = useState<Columns>(() => group(stages, deals, sort));
  const [source, setSource] = useState(deals);
  const [sortSource, setSortSource] = useState(sort);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingLost, setPendingLost] = useState<PendingLost | null>(null);
  const snapshot = useRef<Columns>(columns); // state at drag start, used to roll back
  const startColumn = useRef<string | undefined>(undefined);

  // When fresh data arrives from the server (after a mutation or a realtime refresh), re-group it.
  // Skipped mid-drag so a refresh cannot yank the card away; the next render after the drop picks it up.
  if ((source !== deals || sortSource !== sort) && !activeId) {
    setSource(deals);
    setSortSource(sort);
    setColumns(group(stages, deals, sort));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeDeal = activeId ? Object.values(columns).flat().find((d) => d.id === activeId) : undefined;

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
    snapshot.current = columns;
    startColumn.current = findColumn(columns, e.active.id);
  }

  // While dragging over another column, move the card into it so the target column opens a gap.
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    setColumns((prev) => {
      const from = findColumn(prev, active.id);
      const to = findColumn(prev, over.id);
      if (!from || !to || from === to) return prev;
      const item = prev[from].find((d) => d.id === active.id)!;
      const overIndex = prev[to].findIndex((d) => d.id === over.id);
      const index = overIndex >= 0 ? overIndex : prev[to].length;
      return {
        ...prev,
        [from]: prev[from].filter((d) => d.id !== active.id),
        [to]: [...prev[to].slice(0, index), item, ...prev[to].slice(index)],
      };
    });
  }

  function rollback(prev: Columns) {
    setColumns(prev);
  }

  function persist(dealId: string, stageId: string, position: number, prev: Columns, reason?: string) {
    moveDeal(dealId, stageId, position, reason).then((res) => {
      if (res.ok) return;
      rollback(prev);
      toast.error(te(res.error));
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    const prev = snapshot.current;
    if (!over) {
      rollback(prev);
      return;
    }

    // Reorder inside a column (cross-column moves were already applied in onDragOver).
    let next = columns;
    const col = findColumn(columns, active.id);
    const overCol = findColumn(columns, over.id);
    if (col && col === overCol) {
      const oldIndex = columns[col].findIndex((d) => d.id === active.id);
      const newIndex = columns[col].findIndex((d) => d.id === over.id);
      if (newIndex >= 0 && oldIndex !== newIndex) next = { ...columns, [col]: arrayMove(columns[col], oldIndex, newIndex) };
    }

    const finalCol = findColumn(next, active.id);
    if (!finalCol) return;
    const list = next[finalCol];
    const dealId = String(active.id);
    const unchanged = finalCol === startColumn.current && prev[finalCol]?.findIndex((d) => d.id === dealId) === list.findIndex((d) => d.id === dealId);
    if (unchanged) {
      setColumns(next);
      return;
    }

    // With a sort on, order inside a column comes from the sort, so only a move to another stage counts;
    // the card goes to the end of that stage's manual order.
    if (!manual && finalCol === startColumn.current) {
      setColumns(prev);
      return;
    }
    const others = list.filter((d) => d.id !== dealId).map((d) => d.position);
    const position = manual ? positionFor(list, dealId) : others.length ? Math.max(...others) + 1000 : 1000;
    const stage = stages.find((s) => s.id === finalCol)!;
    const original = prev[startColumn.current ?? finalCol]?.find((d) => d.id === dealId);
    // Optimistic update: show the card in its new place immediately.
    const moved = list.map((d) => (d.id === dealId ? { ...d, stage_id: finalCol, position, ...(finalCol !== startColumn.current && { stage_changed_at: new Date().toISOString() }) } : d));
    setColumns({ ...next, [finalCol]: manual ? moved : sortDeals(moved, sort, stages) });

    if (stage.is_lost && (finalCol !== startColumn.current || !original?.lost_reason)) {
      setPendingLost({ dealId, stageId: finalCol, position, snapshot: prev });
      return; // wait for the reason
    }
    persist(dealId, finalCol, position, prev, stage.is_lost ? original?.lost_reason ?? undefined : undefined);
  }

  function confirmLost(reason: string) {
    if (!pendingLost) return;
    persist(pendingLost.dealId, pendingLost.stageId, pendingLost.position, pendingLost.snapshot, reason);
    setPendingLost(null);
  }

  return (
    <>
      <DndContext
        id="deals-board"
        sensors={sensors}
        collisionDetection={detectCollision}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          rollback(snapshot.current);
        }}
      >
        <div className="flex gap-3 overflow-x-auto pb-4">
          {stages.map((stage) => {
            const cards = columns[stage.id] ?? [];
            const sum = cards.reduce((acc, d) => acc + d.amount_kzt, 0);
            return (
              <Column key={stage.id} stage={stage} label={stageLabel(stage)} count={cards.length} sum={money(sum)} emptyText={t("emptyColumn")}>
                <SortableContext items={cards.map((d) => d.id)} strategy={verticalListSortingStrategy}>
                  {cards.map((d) => (
                    <SortableCard key={d.id} deal={d} nowMs={nowMs} />
                  ))}
                </SortableContext>
              </Column>
            );
          })}
        </div>
        <DragOverlay>{activeDeal ? <DealCardView deal={activeDeal} nowMs={nowMs} overlay /> : null}</DragOverlay>
      </DndContext>

      <LostReasonDialog
        open={!!pendingLost}
        onOpenChange={(open) => {
          if (!open && pendingLost) {
            rollback(pendingLost.snapshot); // cancelled: put the card back
            setPendingLost(null);
          }
        }}
        onConfirm={confirmLost}
      />
    </>
  );
}

function Column({
  stage,
  label,
  count,
  sum,
  emptyText,
  children,
}: {
  stage: StageRow;
  label: string;
  count: number;
  sum: string;
  emptyText: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id, data: { type: "column" } });
  return (
    <section className="flex w-72 shrink-0 flex-col rounded-xl bg-muted/50 p-2">
      <header className="mb-2 flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("size-2.5 shrink-0 rounded-full", stageDotClass(stage.color))} />
          <h2 className="truncate text-sm font-semibold">{label}</h2>
          <span className="rounded-full bg-background px-1.5 text-xs text-muted-foreground tabular-nums">{count}</span>
        </div>
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{sum}</span>
      </header>
      <div ref={setNodeRef} className={cn("flex min-h-24 flex-1 flex-col gap-2 rounded-lg p-0.5 transition-colors", isOver && "bg-primary/5")}>
        {children}
        {count === 0 && (
          <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">{emptyText}</div>
        )}
      </div>
    </section>
  );
}

function SortableCard({ deal, nowMs }: { deal: DealRow; nowMs: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
    >
      <DealCardView deal={deal} nowMs={nowMs} />
    </div>
  );
}
