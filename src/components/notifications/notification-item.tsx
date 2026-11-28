"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";
import {
  BanknoteIcon,
  BriefcaseIcon,
  CheckSquareIcon,
  MessageSquareIcon,
  UserCheckIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotificationKind, NotificationRow } from "./types";

const KIND_ICON: Record<NotificationKind, LucideIcon> = {
  message: MessageSquareIcon,
  conversation_assigned: UserCheckIcon,
  deal_assigned: BriefcaseIcon,
  task_assigned: CheckSquareIcon,
  invoice_paid: BanknoteIcon,
};

/** Translated one-line sentence for a notification, built from `kind` + stored plain data. */
export function useNotificationText() {
  const t = useTranslations("notifications");
  return (n: Pick<NotificationRow, "kind" | "title">) => t(`kinds.${n.kind}`, { title: n.title });
}

export function NotificationItem({
  n,
  onSelect,
  className,
}: {
  n: NotificationRow;
  onSelect: (n: NotificationRow) => void;
  className?: string;
}) {
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const text = useNotificationText();
  const Icon = KIND_ICON[n.kind];
  return (
    <button
      type="button"
      onClick={() => onSelect(n)}
      className={cn(
        "flex w-full items-start gap-3 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
        className,
      )}
    >
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block leading-snug", !n.is_read && "font-medium")}>{text(n)}</span>
        {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
        <span className="block text-xs text-muted-foreground">{format.relativeTime(new Date(n.created_at), now)}</span>
      </span>
      {!n.is_read && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-hidden />}
    </button>
  );
}
