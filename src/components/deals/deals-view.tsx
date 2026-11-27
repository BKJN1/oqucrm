"use client";

import { useEffect, useState } from "react";
import { KanbanIcon, PlusIcon, TableIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DealBoard } from "./deal-board";
import { DealFormDialog } from "./deal-form-dialog";
import { DealsTable } from "./deals-table";
import type { CourseOption, DealRow, Option, StageRow } from "./types";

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
        <Button onClick={() => setCreateOpen(true)}>
          <PlusIcon />
          {t("newDeal")}
        </Button>
      </div>

      {view === "board" ? (
        <DealBoard stages={stages} deals={deals} nowMs={nowMs} />
      ) : (
        <DealsTable
          deals={deals}
          stages={stages}
          courses={courses.map(({ value, label }) => ({ value, label }))}
          owners={owners}
          canDelete={canDelete}
          nowMs={nowMs}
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
