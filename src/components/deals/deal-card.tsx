"use client";

import { CalendarClockIcon, ClockIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { daysSince, initials, type DealRow } from "./types";

/** Money in tenge: 150000 -> "150 000 ₸" (locale-aware). */
export function useMoney() {
  const format = useFormatter();
  const tc = useTranslations("common");
  return (n: number) => tc("currency", { amount: format.number(n) });
}

/** Pure visual card (also rendered inside the DragOverlay). */
export function DealCardView({ deal, nowMs, overlay }: { deal: DealRow; nowMs: number; overlay?: boolean }) {
  const t = useTranslations("deals");
  const format = useFormatter();
  const money = useMoney();
  const days = daysSince(deal.stage_changed_at, nowMs);

  return (
    <div
      className={cn(
        "grid cursor-grab gap-2 rounded-lg border bg-card p-3 text-sm shadow-xs active:cursor-grabbing",
        overlay && "rotate-2 shadow-lg ring-1 ring-primary/30",
      )}
    >
      <Link href={`/deals/${deal.id}`} className="line-clamp-2 leading-snug font-medium hover:underline" draggable={false}>
        {deal.title}
      </Link>
      <div className="grid gap-0.5 text-xs text-muted-foreground">
        {deal.contact && <span className="truncate">{deal.contact.full_name}</span>}
        {deal.course && <span className="truncate">{deal.course.name}</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold tabular-nums">{money(deal.amount_kzt)}</span>
        {deal.owner && (
          <Avatar size="sm" title={deal.owner.full_name}>
            <AvatarFallback>{initials(deal.owner.full_name)}</AvatarFallback>
          </Avatar>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        {deal.trial_at ? (
          <span className="flex items-center gap-1">
            <CalendarClockIcon className="size-3.5" />
            {format.dateTime(new Date(deal.trial_at), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
          </span>
        ) : (
          <span />
        )}
        <span className="flex items-center gap-1" title={t("daysInStageHint")}>
          <ClockIcon className="size-3.5" />
          {t("days", { count: days })}
        </span>
      </div>
    </div>
  );
}
