"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Bot, Inbox, Search, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AiLeadBadge } from "@/components/ai";
import { cn } from "@/lib/utils";
import type { ConversationItem, InboxViewer } from "./types";

type Filter = "all" | "mine" | "unassigned" | "unread" | "closed";
const FILTERS: Filter[] = ["all", "mine", "unassigned", "unread", "closed"];

export function ChannelIcon({ channel, className }: { channel: ConversationItem["channel"]; className?: string }) {
  const Icon = channel === "telegram" ? Send : channel === "simulated" ? Bot : Inbox;
  return <Icon className={cn("size-3.5", className)} aria-hidden />;
}

/** Time of day for today's messages, short date otherwise. */
export function useShortTime() {
  const format = useFormatter();
  return (iso: string) => {
    const d = new Date(iso);
    const sameDay = d.toDateString() === new Date().toDateString();
    return sameDay
      ? format.dateTime(d, { hour: "2-digit", minute: "2-digit" })
      : format.dateTime(d, { day: "numeric", month: "short" });
  };
}

export function ConversationList({
  conversations,
  selectedId,
  viewer,
  onSelect,
}: {
  conversations: ConversationItem[];
  selectedId: string | null;
  viewer: InboxViewer;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations("inbox");
  const tc = useTranslations("enums.channel");
  const shortTime = useShortTime();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter === "closed" ? c.status !== "closed" : c.status === "closed") return false;
      if (filter === "mine" && c.assigneeId !== viewer.id) return false;
      if (filter === "unassigned" && c.assigneeId) return false;
      if (filter === "unread" && c.unread === 0) return false;
      if (!q) return true;
      return (c.contactName ?? "").toLowerCase().includes(q) || (c.preview ?? "").toLowerCase().includes(q);
    });
  }, [conversations, filter, query, viewer.id]);

  const unreadTotal = conversations.reduce((n, c) => n + (c.status === "open" && c.unread > 0 ? 1 : 0), 0);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="space-y-2 border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchPlaceholder")} className="pl-8" />
        </div>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                filter === f ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {t(`filters.${f}`)}
              {f === "unread" && unreadTotal > 0 ? ` · ${unreadTotal}` : ""}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
            <Inbox className="size-8 opacity-50" />
            <p className="font-medium text-foreground">{conversations.length === 0 ? t("emptyList") : t("emptyFiltered")}</p>
            {conversations.length === 0 && <p>{t("emptyListHint")}</p>}
          </div>
        ) : (
          <ul>
            {visible.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  className={cn(
                    "flex w-full items-start gap-3 border-b px-3 py-3 text-left transition-colors hover:bg-muted/60",
                    selectedId === c.id && "bg-muted",
                  )}
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {(c.contactName ?? "?").slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm", c.unread > 0 ? "font-semibold" : "font-medium")}>
                        {c.contactName ?? t("unknownContact")}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">{shortTime(c.lastMessageAt)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted-foreground">{c.preview ?? t("noMessages")}</span>
                      {c.unread > 0 && <Badge className="h-5 min-w-5 shrink-0 justify-center px-1.5">{c.unread}</Badge>}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-muted-foreground">
                      <span className="flex items-center gap-1 text-xs" title={tc(c.channel)}>
                        <ChannelIcon channel={c.channel} />
                        {tc(c.channel)}
                      </span>
                      <AiLeadBadge conversationId={c.id} compact />
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
