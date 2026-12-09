"use client";

import { useEffect, useState } from "react";
import { ArrowDownWideNarrowIcon, ArrowUpNarrowWideIcon, KanbanIcon, PlusIcon, TableIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DealBoard } from "./deal-board";
import { DealFormDialog } from "./deal-form-dialog";
import { DealsTable } from "./deals-table";
import { OptionSelect } from "./option-select";
import { DEFAULT_DIR, DEFAULT_SORT, SORT_KEYS, type DealSort, type SortKey } from "./sort";
import type { CourseOption, DealRow, Option, StageRow } from "./types";

const ALL_OWNERS = "__all";

/** /deals page body: Board | Table toggle, "New deal" dialog and the realtime subscription. */
export function DealsView({
  stages,
  deals,
  contacts,
  courses,
  owners,
  canDelete,
  nowMs,
}: {
  stages: StageRow[];
  deals: DealRow[];
  contacts: Option[];
  courses: CourseOption[];
  owners: Option[] | null;
  canDelete: boolean;
  nowMs: number;
}) {
  const t = useTranslations("deals");
  const router = useRouter();
  const [view, setView] = useState<"board" | "table">("board");
  const [createOpen, setCreateOpen] = useState(false);
  const [sort, setSortState] = useState<DealSort>(DEFAULT_SORT);
  // Head/admin only (owners is null for managers, who only ever receive their own deals): narrow the board to one owner.
  const [boardOwner, setBoardOwner] = useState<string | null>(ALL_OWNERS);
  const boardDeals = boardOwner && boardOwner !== ALL_OWNERS ? deals.filter((d) => d.owner_id === boardOwner) : deals;

  // The chosen sort is a per-browser convenience; storage may be unavailable (private mode), so never rely on it.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("oqucrm.deals.sort") ?? "null") as DealSort | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration to avoid a mismatch
      if (saved && SORT_KEYS.includes(saved.key) && (saved.dir === 1 || saved.dir === -1)) setSortState(saved);
    } catch {}
  }, []);
  function setSort(next: DealSort) {
    setSortState(next);
    try {
      localStorage.setItem("oqucrm.deals.sort", JSON.stringify(next));
    } catch {}
  }

  // Realtime: when anyone changes a deal, re-fetch the page data (debounced so a burst = one refresh).
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel("deals-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "deals" }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => router.refresh(), 500);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [router]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={view} onValueChange={(v) => setView(v as "board" | "table")}>
          <TabsList>
            <TabsTrigger value="board">
              <KanbanIcon />
              {t("board")}
            </TabsTrigger>
            <TabsTrigger value="table">
              <TableIcon />
              {t("table")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap items-center gap-2">
          {owners && view === "board" && (
            <OptionSelect
              className="w-52"
              value={boardOwner}
              onChange={setBoardOwner}
              options={[{ value: ALL_OWNERS, label: t("allOwners") }, ...owners]}
              placeholder={t("allOwners")}
            />
          )}
          <span className="text-sm text-muted-foreground">{t("sort.label")}</span>
          <OptionSelect
            className="w-52"
            value={sort.key}
            onChange={(v) => v && setSort({ key: v as SortKey, dir: DEFAULT_DIR[v as SortKey] })}
            options={SORT_KEYS.map((k) => ({ value: k, label: t(`sort.keys.${k}`) }))}
          />
          {sort.key !== "manual" && (
            <Button
              variant="outline"
              size="icon"
              aria-label={sort.dir === 1 ? t("sort.asc") : t("sort.desc")}
              title={sort.dir === 1 ? t("sort.asc") : t("sort.desc")}
              onClick={() => setSort({ ...sort, dir: sort.dir === 1 ? -1 : 1 })}
            >
              {sort.dir === 1 ? <ArrowUpNarrowWideIcon /> : <ArrowDownWideNarrowIcon />}
            </Button>
          )}
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <PlusIcon />
          {t("newDeal")}
        </Button>
      </div>

      {view === "board" ? (
        <>
          {sort.key !== "manual" && <p className="-mt-2 text-xs text-muted-foreground">{t("sort.boardHint")}</p>}
          <DealBoard stages={stages} deals={boardDeals} nowMs={nowMs} sort={sort} />
        </>
      ) : (
        <DealsTable
          deals={deals}
          stages={stages}
          courses={courses.map(({ value, label }) => ({ value, label }))}
          owners={owners}
          canDelete={canDelete}
          nowMs={nowMs}
          sort={sort}
          onSortChange={setSort}
        />
      )}

      <DealFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        stages={stages}
        contacts={contacts}
        courses={courses}
        owners={owners}
      />
    </div>
  );
}
