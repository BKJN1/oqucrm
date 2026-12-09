"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { MessageSquare, Radio } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { markRead } from "@/app/[locale]/(app)/inbox/actions";
import { ConversationList } from "./conversation-list";
import { MessageThread } from "./message-thread";
import { ContactPanel } from "./contact-panel";
import type { CourseOption, StageRow } from "@/components/deals/types";
import { SimulateDialog } from "./simulate-dialog";
import { StartDialog } from "./start-dialog";
import type {
  ContactInfo,
  ConversationItem,
  DealItem,
  GroupOption,
  InvoiceItem,
  InboxViewer,
  ManagerOption,
  MessageItem,
  StartableContact,
  TemplateItem,
} from "./types";

/** True when the viewport matches the media query (false during SSR). */
function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any -- realtime payload rows are untyped */
const toMessage = (r: any): MessageItem => ({
  id: r.id,
  direction: r.direction,
  body: r.body,
  senderId: r.sender_id,
  status: r.status,
  error: r.error,
  createdAt: r.created_at,
  isAuto: !!r.is_auto,
  attachment: r.attachment ? { kind: r.attachment.kind, name: r.attachment.name ?? null } : null,
});

type Live = { conversationId: string | null; upserts: Record<string, MessageItem>; deleted: string[] };

export function InboxShell(props: {
  viewer: InboxViewer;
  conversations: ConversationItem[];
  selectedId: string | null;
  messages: MessageItem[];
  contact: ContactInfo | null;
  deals: DealItem[];
  invoices: InvoiceItem[];
  groups: GroupOption[];
  stages: StageRow[];
  courses: CourseOption[];
  templates: TemplateItem[];
  managers: ManagerOption[];
  startable: StartableContact[];
  canSimulate: boolean;
}) {
  const { viewer, conversations, selectedId, contact, deals, invoices, groups, stages, courses, templates, managers, startable, canSimulate } = props;
  const t = useTranslations("inbox");
  const router = useRouter();
  const wide = useMediaQuery("(min-width: 1280px)");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [live, setLive] = useState<Live>({ conversationId: null, upserts: {}, deleted: [] });

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  // --- Realtime -------------------------------------------------------------------------
  // Refs keep the subscription callbacks fresh without re-subscribing on every render.
  const selectedRef = useRef(selectedId);
  const convRef = useRef(conversations);
  const unreadSeen = useRef(new Map<string, number>());
  useEffect(() => {
    selectedRef.current = selectedId;
    convRef.current = conversations;
    unreadSeen.current = new Map(conversations.map((c) => [c.id, c.unread]));
  }, [selectedId, conversations]);

  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshSoon = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => router.refresh(), 300);
  }, [router]);

  const openConversation = useCallback(
    (id: string | null) => {
      router.push(id ? { pathname: "/inbox", query: { c: id } } : "/inbox");
    },
    [router],
  );

  // Conversations are org-wide: new chats, unread counters, assignee changes.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("inbox-conversations")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, (payload) => {
        if (payload.eventType !== "DELETE") {
          const row = payload.new as any;
          const before = unreadSeen.current.get(row.id) ?? 0;
          if (row.unread_count > before) {
            if (row.id !== selectedRef.current) {
              const name = convRef.current.find((c) => c.id === row.id)?.contactName ?? t("unknownContact");
              toast(t("newMessageToast", { name }), {
                description: row.last_message_preview ?? undefined,
                action: { label: t("open"), onClick: () => openConversation(row.id) },
              });
            }
          }
          unreadSeen.current.set(row.id, row.unread_count);
        }
        refreshSoon();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [openConversation, refreshSoon, t]);

  // Messages of the open conversation appear instantly (no reload).
  useEffect(() => {
    if (!selectedId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`inbox-messages-${selectedId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `conversation_id=eq.${selectedId}` },
        (payload) => {
          setLive((prev) => {
            const base: Live = prev.conversationId === selectedId ? prev : { conversationId: selectedId, upserts: {}, deleted: [] };
            if (payload.eventType === "DELETE") {
              return { ...base, deleted: [...base.deleted, (payload.old as any).id] };
            }
            const m = toMessage(payload.new);
            return { ...base, upserts: { ...base.upserts, [m.id]: m } };
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedId]);

  // Server rows + realtime changes, sorted by time.
  const messages = useMemo(() => {
    const active = live.conversationId === selectedId ? live : null;
    const map = new Map(props.messages.map((m) => [m.id, m]));
    if (active) {
      Object.values(active.upserts).forEach((m) => map.set(m.id, m));
      active.deleted.forEach((id) => map.delete(id));
    }
    return [...map.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [props.messages, live, selectedId]);

  // Opening a conversation (or receiving into it) clears its unread badge.
  const unread = selected?.unread ?? 0;
  useEffect(() => {
    if (selectedId && unread > 0) void markRead({ conversationId: selectedId });
  }, [selectedId, unread]);

  const panel = selected ? <ContactPanel conversation={selected} contact={contact} deals={deals} invoices={invoices} groups={groups} stages={stages} courses={courses} /> : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Radio className="size-3.5 text-emerald-500" /> {t("live")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <StartDialog contacts={startable} onStarted={openConversation} />
          {canSimulate && <SimulateDialog onDone={(id) => id && openConversation(id)} />}
        </div>
      </div>

      <div className="grid h-[calc(100dvh-9.5rem)] min-h-[28rem] overflow-hidden rounded-xl border bg-background lg:grid-cols-[20rem_1fr] xl:grid-cols-[20rem_1fr_20rem]">
        <div className={`${selected ? "hidden lg:flex" : "flex"} min-h-0 flex-col border-r`}>
          <ConversationList conversations={conversations} selectedId={selectedId} viewer={viewer} onSelect={openConversation} />
        </div>

        <div className={`${selected ? "flex" : "hidden lg:flex"} min-h-0 min-w-0 flex-col`}>
          {selected ? (
            <MessageThread
              key={selected.id}
              conversation={selected}
              messages={messages}
              viewer={viewer}
              managers={managers}
              templates={templates}
              contact={contact}
              onBack={() => openConversation(null)}
              onToggleContact={wide ? undefined : () => setSheetOpen(true)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground">
              <MessageSquare className="size-10 opacity-40" />
              <p className="font-medium text-foreground">{t("selectPrompt")}</p>
              <p className="text-sm">{t("selectPromptHint")}</p>
            </div>
          )}
        </div>

        {wide && panel && <div className="flex min-h-0 flex-col border-l">{panel}</div>}
      </div>

      {!wide && (
        <Sheet open={sheetOpen && !!selected} onOpenChange={setSheetOpen}>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>{t("thread.contactInfo")}</SheetTitle>
            </SheetHeader>
            {panel}
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
