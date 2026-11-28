"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { BellIcon } from "lucide-react";
import { toast } from "sonner";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { markAllNotificationsRead, markNotificationRead } from "@/app/[locale]/(app)/notifications/actions";
import { NotificationItem, useNotificationText } from "./notification-item";
import type { NotificationRow } from "./types";

const MAX_ITEMS = 20;

export function NotificationBell({
  userId,
  initialItems,
  initialUnread,
}: {
  userId: string;
  initialItems: NotificationRow[];
  initialUnread: number;
}) {
  const t = useTranslations("notifications");
  const text = useNotificationText();
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState(initialItems);
  const [unread, setUnread] = useState(initialUnread);
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();

  function go(link: string | null) {
    if (link) router.push(link as never);
  }

  // Latest values for the long-lived realtime callback.
  const latest = useRef({ pathname, text, go, openLabel: t("open") });
  useEffect(() => {
    latest.current = { pathname, text, go, openLabel: t("open") };
  });

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          const n = payload.new as NotificationRow;
          const cur = latest.current;
          setItems((prev) => (prev.some((p) => p.id === n.id) ? prev : [n, ...prev].slice(0, MAX_ITEMS)));
          if (!n.is_read) setUnread((c) => c + 1);
          // The inbox page shows its own toast for new messages.
          if (n.kind === "message" && cur.pathname.startsWith("/inbox")) return;
          toast(cur.text(n), {
            description: n.body ?? undefined,
            action: n.link ? { label: cur.openLabel, onClick: () => cur.go(n.link) } : undefined,
          });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // Tab title gets an "(N)" prefix while there is something unread.
  useEffect(() => {
    const strip = (s: string) => s.replace(/^\(\d+\)\s/, "");
    const apply = () => {
      const next = unread > 0 ? `(${unread}) ${strip(document.title)}` : strip(document.title);
      if (document.title !== next) document.title = next;
    };
    apply();
    const el = document.querySelector("title");
    const obs = new MutationObserver(apply);
    if (el) obs.observe(el, { childList: true, characterData: true, subtree: true });
    return () => {
      obs.disconnect();
      document.title = strip(document.title);
    };
  }, [unread, pathname]);

  function select(n: NotificationRow) {
    setOpen(false);
    if (!n.is_read) {
      setItems((prev) => prev.map((p) => (p.id === n.id ? { ...p, is_read: true } : p)));
      setUnread((c) => Math.max(0, c - 1));
      startTransition(async () => {
        const res = await markNotificationRead(n.id);
        if (!res.ok) toast.error(t("failed"));
      });
    }
    go(n.link);
  }

  function markAll() {
    setItems((prev) => prev.map((p) => ({ ...p, is_read: true })));
    setUnread(0);
    startTransition(async () => {
      const res = await markAllNotificationsRead();
      if (!res.ok) toast.error(t("failed"));
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" size="icon" className="relative" aria-label={t("title")} />}>
        <BellIcon />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-1.5rem)] gap-0 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <span className="text-sm font-medium">{t("title")}</span>
          <Button variant="ghost" size="xs" onClick={markAll} disabled={unread === 0}>
            {t("markAllRead")}
          </Button>
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            items.map((n) => <NotificationItem key={n.id} n={n} onSelect={select} />)
          )}
        </div>
        <div className="border-t p-1">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            nativeButton={false}
            render={<Link href="/notifications" onClick={() => setOpen(false)} />}
          >
            {t("viewAll")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
