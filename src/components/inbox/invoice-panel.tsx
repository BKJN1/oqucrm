"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { BellRing, Check, Loader2, Plus, ReceiptText, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SimpleSelect } from "@/components/admin/simple-select";
import { cancelInvoice, createInvoice, markInvoicePaid, resendInvoice } from "@/app/[locale]/(app)/inbox/invoice-actions";
import type { DealItem, GroupOption, InvoiceItem } from "./types";

const METHODS = ["kaspi", "card", "cash", "transfer"] as const;
type Method = (typeof METHODS)[number];

const STATUS_VARIANT = { pending: "outline", paid: "default", cancelled: "secondary" } as const;

/** Invoices of the contact in the inbox side panel: issue -> client pays and sends the receipt -> "Paid". */
export function InvoicePanel({
  contactId,
  conversationId,
  deals,
  groups,
  invoices,
}: {
  contactId: string;
  conversationId: string;
  deals: DealItem[];
  groups: GroupOption[];
  invoices: InvoiceItem[];
}) {
  const t = useTranslations("inbox.invoice");
  const te = useTranslations("errors");
  const tm = useTranslations("enums.paymentMethod");
  const tc = useTranslations("common");
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const [createOpen, setCreateOpen] = useState(false);
  // A new key per opening remounts the form, so the default deal is the current open deal, not the one from first render.
  const [formKey, setFormKey] = useState(0);
  const [paying, setPaying] = useState<InvoiceItem | null>(null);

  const fail = (error: string) => toast.error(te.has(error) ? te(error) : te("unknown"));
  const money = (n: number) => tc("currency", { amount: n.toLocaleString("ru-RU") });

  function cancel(inv: InvoiceItem) {
    startTransition(async () => {
      const res = await cancelInvoice({ invoiceId: inv.id, notifyClient: true });
      if (res.ok) toast.success(t("cancelledToast", { number: inv.number }));
      else fail(res.error);
    });
  }
  function remind(inv: InvoiceItem) {
    startTransition(async () => {
      const res = await resendInvoice({ invoiceId: inv.id });
      if (!res.ok) {
        fail(res.error);
        return;
      }
      if (res.data?.delivery === "failed") toast.warning(t("deliveryFailed"));
      else toast.success(t("reminded"));
    });
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("title")}</h3>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => {
            setFormKey((k) => k + 1);
            setCreateOpen(true);
          }}
        >
          <Plus /> {t("create")}
        </Button>
      </div>
      {invoices.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="space-y-2">
          {invoices.map((inv) => (
            <li key={inv.id} className="rounded-lg border p-2.5 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    №{inv.number} · {inv.description}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {money(inv.amountKzt)}
                    {inv.lessons > 0 && ` · ${t("lessonsShort", { count: inv.lessons })}`}
                    {" · "}
                    {format.dateTime(new Date(inv.paidAt ?? inv.createdAt), { day: "numeric", month: "short" })}
                    {inv.method && ` · ${tm(inv.method)}`}
                  </div>
                </div>
                <Badge variant={STATUS_VARIANT[inv.status]}>{t(`status.${inv.status}`)}</Badge>
              </div>
              {inv.status === "pending" && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button size="xs" disabled={pending} onClick={() => setPaying(inv)}>
                    <Check /> {t("markPaid")}
                  </Button>
                  <Button size="xs" variant="outline" disabled={pending} onClick={() => remind(inv)}>
                    <BellRing /> {t("remind")}
                  </Button>
                  <Button size="xs" variant="ghost" disabled={pending} onClick={() => cancel(inv)}>
                    <X /> {t("cancel")}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <CreateInvoiceDialog
        key={formKey}
        open={createOpen}
        onOpenChange={setCreateOpen}
        contactId={contactId}
        conversationId={conversationId}
        deals={deals}
        groups={groups}
      />
      <PaidDialog invoice={paying} onClose={() => setPaying(null)} />
    </section>
  );
}

function CreateInvoiceDialog({
  open,
  onOpenChange,
  contactId,
  conversationId,
  deals,
  groups,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contactId: string;
  conversationId: string;
  deals: DealItem[];
  groups: GroupOption[];
}) {
  const t = useTranslations("inbox.invoice");
  const te = useTranslations("errors");
  const [pending, startTransition] = useTransition();
  const openDeal = deals.find((d) => d.stageCode !== "paid" && d.stageCode !== "lost") ?? deals[0];
  const [dealId, setDealId] = useState(openDeal?.id ?? "none");
  const [groupId, setGroupId] = useState("none");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [lessons, setLessons] = useState("8");
  const [send, setSend] = useState(true);

  function pickGroup(id: string) {
    setGroupId(id);
    const g = groups.find((x) => x.id === id);
    if (g) {
      if (!description) setDescription(`${g.courseName} — ${g.name}`);
      if (!amount && g.priceKzt > 0) setAmount(String(g.priceKzt));
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createInvoice({
        contactId,
        conversationId,
        dealId: dealId === "none" ? null : dealId,
        groupId: groupId === "none" ? null : groupId,
        description,
        amountKzt: Number(amount),
        lessons: Number(lessons || 0),
        send,
      });
      if (!res.ok) {
        toast.error(te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      if (res.data?.delivery === "failed") toast.warning(t("deliveryFailed"));
      else toast.success(res.data?.delivery === "sent" ? t("createdSent") : t("created"));
      onOpenChange(false);
      setDescription("");
      setAmount("");
      setGroupId("none");
    });
  }

  const noneLabel = t("none");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4 *:min-w-0">
          <DialogHeader>
            <DialogTitle>{t("createTitle")}</DialogTitle>
            <DialogDescription>{t("createDescription")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="inv-group">{t("group")}</Label>
            <SimpleSelect
              id="inv-group"
              value={groupId}
              onChange={pickGroup}
              options={[{ value: "none", label: noneLabel }, ...groups.map((g) => ({ value: g.id, label: `${g.name} (${g.courseName})` }))]}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="inv-desc">{t("description")}</Label>
            <Input id="inv-desc" required maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("descriptionPlaceholder")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="inv-amount">{t("amount")}</Label>
              <Input id="inv-amount" required type="number" min={1} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="inv-lessons">{t("lessons")}</Label>
              <Input id="inv-lessons" type="number" min={0} disabled={groupId === "none"} value={lessons} onChange={(e) => setLessons(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="inv-deal">{t("deal")}</Label>
            <SimpleSelect
              id="inv-deal"
              value={dealId}
              onChange={setDealId}
              options={[{ value: "none", label: noneLabel }, ...deals.map((d) => ({ value: d.id, label: d.title }))]}
            />
            <p className="text-xs text-muted-foreground">{t("dealHint")}</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={send} onCheckedChange={setSend} />
            {t("sendToChat")}
          </label>
          <DialogFooter>
            <Button type="submit" disabled={pending || !description.trim() || !(Number(amount) > 0)}>
              {pending ? <Loader2 className="animate-spin" /> : <ReceiptText />} {t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaidDialog({ invoice, onClose }: { invoice: InvoiceItem | null; onClose: () => void }) {
  const t = useTranslations("inbox.invoice");
  const te = useTranslations("errors");
  const tm = useTranslations("enums.paymentMethod");
  const [pending, startTransition] = useTransition();
  const [method, setMethod] = useState<Method>("kaspi");
  const [notify, setNotify] = useState(true);

  function confirm() {
    if (!invoice) return;
    startTransition(async () => {
      const res = await markInvoicePaid({ invoiceId: invoice.id, method, notifyClient: notify });
      if (!res.ok) {
        toast.error(te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      toast.success(t("paidToast", { number: invoice.number }));
      onClose();
    });
  }

  return (
    <Dialog open={!!invoice} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("paidTitle", { number: invoice?.number ?? 0 })}</DialogTitle>
          <DialogDescription>{t("paidDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="inv-method">{t("method")}</Label>
          <SimpleSelect id="inv-method" value={method} onChange={(v) => setMethod(v as Method)} options={METHODS.map((m) => ({ value: m, label: tm(m) }))} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={notify} onCheckedChange={setNotify} />
          {t("thankClient")}
        </label>
        <DialogFooter>
          <Button disabled={pending} onClick={confirm}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />} {t("confirmPaid")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
