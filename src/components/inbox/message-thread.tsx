"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { AlertCircle, ArrowLeft, Bot, Check, CheckCheck, Paperclip, Clock, Inbox, MoreVertical, PanelRight, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  assignConversation,
  closeConversation,
  deleteMessage,
  markUnread,
  reopenConversation,
  retryFailedMessage,
} from "@/app/[locale]/(app)/inbox/actions";
import { cn } from "@/lib/utils";
import { ChannelIcon } from "./conversation-list";
import { Composer } from "./composer";
import type { ContactInfo, ConversationItem, InboxViewer, ManagerOption, MessageItem, TemplateItem } from "./types";

export function MessageThread({
  conversation,
  messages,
  viewer,
  managers,
  templates,
  contact,
  onBack,
  onToggleContact,
}: {
  conversation: ConversationItem;
  messages: MessageItem[];
  viewer: InboxViewer;
  managers: ManagerOption[];
  templates: TemplateItem[];
  contact: ContactInfo | null;
  onBack: () => void;
  onToggleContact?: () => void;
}) {
  const t = useTranslations("inbox");
  const te = useTranslations("errors");
  const ts = useTranslations("enums.messageStatus");
  const tc = useTranslations("enums.channel");
  const common = useTranslations("common");
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const [toDelete, setToDelete] = useState<MessageItem | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const headOrAdmin = viewer.role !== "manager";
  const closed = conversation.status === "closed";
  const assignee = managers.find((m) => m.id === conversation.assigneeId);
  // Newest client message: our earlier messages count as seen.
  const lastInboundAt = messages.reduce((max, m) => (m.direction === "in" ? Math.max(max, Date.parse(m.createdAt)) : max), 0);

  // Auto-scroll to the newest message whenever the thread changes.
  const lastStatus = messages.at(-1)?.status;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, lastStatus]);

  const errText = (key: string) => (te.has(key) ? te(key) : te("unknown"));

  /** Runs a server action, then shows a success toast or the translated error. */
  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) toast.success(success);
      else toast.error(errText(res.error ?? "unknown"));
    });
  }

  function retry(m: MessageItem) {
    startTransition(async () => {
      const res = await retryFailedMessage({ messageId: m.id });
      if (!res.ok) {
        toast.error(errText(res.error));
        return;
      }
      if (res.data?.status === "failed") toast.error(res.data.error && te.has(res.data.error) ? te(res.data.error) : (res.data.error ?? te("unknown")));
      else toast.success(t("message.retried"));
    });
  }

  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    return d.toDateString() === new Date().toDateString()
      ? t("thread.today")
      : format.dateTime(d, { day: "numeric", month: "long", year: "numeric" });
  };

  return (
    <div className="flex min-h-0 flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 border-b px-3 py-2.5">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onBack} aria-label={t("thread.back")}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-semibold">{conversation.contactName ?? t("unknownContact")}</span>
            <Badge variant="outline" className="gap-1">
              <ChannelIcon channel={conversation.channel} /> {tc(conversation.channel)}
            </Badge>
            {closed && <Badge variant="secondary">{t("filters.closed")}</Badge>}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {t("thread.assignee")}: {conversation.assigneeId ? (assignee?.fullName ?? contact?.ownerName ?? "—") : t("thread.unassigned")}
          </div>
        </div>

        {!conversation.assigneeId && (
          <Button
            size="sm"
            disabled={pending}
            onClick={() => run(() => assignConversation({ conversationId: conversation.id, assigneeId: viewer.id }), t("thread.taken"))}
          >
            {t("thread.take")}
          </Button>
        )}
        {onToggleContact && (
          <Button variant="ghost" size="icon-sm" onClick={onToggleContact} aria-label={t("thread.contactInfo")}>
            <PanelRight />
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("open")} />}>
            <MoreVertical />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {headOrAdmin && (
              <>
                {/* Base UI: a menu label must live inside a group, otherwise the whole page crashes. */}
                <DropdownMenuGroup>
                <DropdownMenuLabel>{t("thread.assignTo")}</DropdownMenuLabel>
                {managers.map((m) => (
                  <DropdownMenuItem
                    key={m.id}
                    disabled={m.id === conversation.assigneeId}
                    onClick={() => run(() => assignConversation({ conversationId: conversation.id, assigneeId: m.id }), t("thread.assigned"))}
                  >
                    {m.fullName}
                  </DropdownMenuItem>
                ))}
                {conversation.assigneeId && (
                  <DropdownMenuItem
                    onClick={() => run(() => assignConversation({ conversationId: conversation.id, assigneeId: null }), t("thread.assigned"))}
                  >
                    {t("thread.unassign")}
                  </DropdownMenuItem>
                )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem onClick={() => run(() => markUnread({ conversationId: conversation.id }), t("thread.markedUnread"))}>
              {t("thread.markUnread")}
            </DropdownMenuItem>
            {closed ? (
              <DropdownMenuItem onClick={() => run(() => reopenConversation({ conversationId: conversation.id }), t("thread.reopened"))}>
                {t("thread.reopen")}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => run(() => closeConversation({ conversationId: conversation.id }), t("thread.closeDone"))}>
                {t("thread.close")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto bg-muted/30 p-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <Inbox className="size-8 opacity-50" />
            {t("noMessages")}
          </div>
        ) : (
          <div className="space-y-2">
            {messages.map((m, i) => {
              const out = m.direction === "out";
              const newDay = i === 0 || new Date(messages[i - 1].createdAt).toDateString() !== new Date(m.createdAt).toDateString();
              const canDelete = headOrAdmin || (out && m.senderId === viewer.id);
              return (
                <div key={m.id}>
                  {newDay && (
                    <div className="my-3 text-center text-xs text-muted-foreground">{dayLabel(m.createdAt)}</div>
                  )}
                  <div className={cn("group flex items-end gap-1", out ? "justify-end" : "justify-start")}>
                    {out && canDelete && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        aria-label={t("message.delete")}
                        onClick={() => setToDelete(m)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                    <div
                      className={cn(
                        "max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm",
                        out ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-background",
                        m.status === "failed" && "bg-destructive/10 text-foreground ring-1 ring-destructive/40",
                      )}
                    >
                      {m.isAuto && (
                        <div className="mb-1 flex items-center gap-1 text-[11px] font-medium opacity-80">
                          <Bot className="size-3" /> {t("message.auto")}
                        </div>
                      )}
                      {m.attachment?.kind === "photo" && (
                        <a href={`/api/telegram/file/${m.id}`} target="_blank" rel="noreferrer" className="mb-1 block">
                          {/* eslint-disable-next-line @next/next/no-img-element -- streamed from Telegram through our auth-checked route */}
                          <img src={`/api/telegram/file/${m.id}`} alt={t("message.photo")} loading="lazy" className="max-h-64 rounded-lg object-cover" />
                        </a>
                      )}
                      {m.attachment?.kind === "document" ? (
                        <a href={`/api/telegram/file/${m.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 underline underline-offset-2">
                          <Paperclip className="size-3.5 shrink-0" /> <span className="break-all">{m.body}</span>
                        </a>
                      ) : (
                        !(m.attachment?.kind === "photo" && m.body.startsWith("📎")) && <p className="break-words whitespace-pre-wrap">{m.body}</p>
                      )}
                      <div className={cn("mt-1 flex items-center justify-end gap-1 text-[11px]", out && m.status !== "failed" ? "text-primary-foreground/70" : "text-muted-foreground")}>
                        {format.dateTime(new Date(m.createdAt), { hour: "2-digit", minute: "2-digit" })}
                        {out && m.status === "pending" && <Clock className="size-3" aria-label={ts("pending")} />}
                        {/* Telegram's Bot API has no read receipts: two ticks only once the client wrote after this message. */}
                        {out && m.status === "sent" && (Date.parse(m.createdAt) < lastInboundAt ? <CheckCheck className="size-3" aria-label={ts("seen")} /> : <Check className="size-3" aria-label={ts("sent")} />)}
                        {out && m.status === "failed" && (
                          <span className="flex items-center gap-1 text-destructive">
                            <AlertCircle className="size-3" />
                            {t("message.failed")}
                            {m.error ? `: ${te.has(m.error) ? te(m.error) : m.error}` : ""}
                          </span>
                        )}
                      </div>
                    </div>
                    {out && m.status === "failed" && (
                      <Button variant="ghost" size="xs" disabled={pending} onClick={() => retry(m)}>
                        <RotateCcw /> {t("message.retry")}
                      </Button>
                    )}
                    {!out && headOrAdmin && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        aria-label={t("message.delete")}
                        onClick={() => setToDelete(m)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {closed && (
        <div className="flex items-center justify-between gap-2 border-t bg-muted px-3 py-2 text-sm text-muted-foreground">
          {t("thread.closedBanner")}
          <Button size="xs" variant="outline" onClick={() => run(() => reopenConversation({ conversationId: conversation.id }), t("thread.reopened"))}>
            {t("thread.reopen")}
          </Button>
        </div>
      )}

      <Composer
        conversationId={conversation.id}
        templates={templates}
        canManageTemplates={headOrAdmin}
        defaultLanguage={contact?.languageCode ?? null}
        disabled={closed}
      />

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("message.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>{t("message.confirmDeleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const m = toDelete;
                setToDelete(null);
                if (m) run(() => deleteMessage({ messageId: m.id }), t("message.deleted"));
              }}
            >
              {common("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
