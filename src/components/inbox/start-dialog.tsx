"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { startConversation } from "@/app/[locale]/(app)/inbox/actions";
import type { StartableContact } from "./types";

/** Opens a conversation for an existing contact that has a Telegram chat but no conversation yet. */
export function StartDialog({ contacts, onStarted }: { contacts: StartableContact[]; onStarted: (conversationId: string) => void }) {
  const t = useTranslations("inbox.start");
  const te = useTranslations("errors");
  const [open, setOpen] = useState(false);
  const [contactId, setContactId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const items = Object.fromEntries(contacts.map((c) => [c.id, c.telegramUsername ? `${c.fullName} (@${c.telegramUsername})` : c.fullName]));

  function submit() {
    if (!contactId) return;
    startTransition(async () => {
      const res = await startConversation({ contactId });
      if (!res.ok) {
        toast.error(te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      toast.success(t("started"));
      setOpen(false);
      setContactId(null);
      if (res.data) onStarted(res.data.conversationId);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <MessageSquarePlus /> <span className="hidden sm:inline">{t("button")}</span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {contacts.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <div className="space-y-1.5">
            <Label>{t("contact")}</Label>
            <Select value={contactId} onValueChange={(v) => setContactId(v)} items={items}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("placeholder")} />
              </SelectTrigger>
              <SelectContent>
                {contacts.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {items[c.id]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <DialogFooter>
          <Button onClick={submit} disabled={pending || !contactId}>
            {pending && <Loader2 className="animate-spin" />} {t("submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
