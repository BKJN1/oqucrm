"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Trash2Icon } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  clearReadNotifications,
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/app/[locale]/(app)/notifications/actions";
import { NotificationItem } from "./notification-item";
import type { NotificationRow } from "./types";

type Filter = "all" | "unread" | "read";

export function NotificationsList({ items }: { items: NotificationRow[] }) {
  const t = useTranslations("notifications");
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, startTransition] = useTransition();

  const shown = items.filter((n) => (filter === "all" ? true : filter === "unread" ? !n.is_read : n.is_read));

  function run(fn: () => Promise<{ ok: boolean }>) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(t("failed"));
      router.refresh();
    });
  }

  function select(n: NotificationRow) {
    if (!n.is_read) void markNotificationRead(n.id);
    if (n.link) router.push(n.link as never);
    else router.refresh();
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(["all", "unread", "read"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
            {t(`filter.${f}`)}
          </Button>
        ))}
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(markAllNotificationsRead)}>
            {t("markAllRead")}
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(clearReadNotifications)}>
            {t("clearRead")}
          </Button>
        </div>
      </div>
      <div className="divide-y rounded-lg border">
        {shown.length === 0 ? (
          <p className="px-3 py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          shown.map((n) => (
            <div key={n.id} className="flex items-center gap-1 pr-2">
              <NotificationItem n={n} onSelect={select} className="flex-1" />
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={t("delete")}
                disabled={pending}
                onClick={() => run(() => deleteNotification(n.id))}
              >
                <Trash2Icon />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
