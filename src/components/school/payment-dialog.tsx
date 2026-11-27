"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createPayment, updatePayment } from "@/app/[locale]/(app)/payments/actions";
import { ContactCombobox, type ContactOption } from "./contact-combobox";
import { almatyDateTimeInput, almatyInputToIso } from "./dates";
import { SimpleSelect } from "./simple-select";

export const PAYMENT_METHODS = ["kaspi", "cash", "card", "transfer"] as const;
const NONE = "none";

/** Data the create dialog needs to offer smart choices (loaded on the server by `loadPaymentOptions`). */
export type PaymentOptions = {
  contacts: ContactOption[];
  groups: { id: string; name: string; lessons_per_month: number }[];
  memberships: { group_id: string; contact_id: string }[];
  deals: { id: string; title: string; contact_id: string }[];
};

export type PaymentEditRow = { id: string; amount_kzt: number; method: string; note: string | null };

type Props = {
  options?: PaymentOptions;
  /** Edit mode: only amount / method / note can change. */
  payment?: PaymentEditRow;
  defaultContactId?: string;
  defaultGroupId?: string;
  /** Either give a trigger (uncontrolled) or control `open` yourself. */
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function PaymentDialog({ options, payment, defaultContactId, defaultGroupId, trigger, open: openProp, onOpenChange }: Props) {
  const t = useTranslations("payments");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const tenum = useTranslations("enums.paymentMethod");
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => (onOpenChange ? onOpenChange(v) : setOpenState(v));
  const [pending, start] = useTransition();

  const [contactId, setContactId] = useState(defaultContactId ?? "");
  const [groupId, setGroupId] = useState(defaultGroupId ?? NONE);
  const [dealId, setDealId] = useState(NONE);
  const [amount, setAmount] = useState(payment ? String(payment.amount_kzt) : "");
  const [method, setMethod] = useState(payment?.method ?? "kaspi");
  const [lessons, setLessons] = useState(() => {
    const g = options?.groups.find((x) => x.id === defaultGroupId);
    return String(g?.lessons_per_month ?? 0);
  });
  const [paidAt, setPaidAt] = useState(() => almatyDateTimeInput());
  const [note, setNote] = useState(payment?.note ?? "");

  // Groups the chosen contact belongs to, and their open deals.
  const contactGroups = useMemo(() => {
    if (!options || !contactId) return [];
    const ids = new Set(options.memberships.filter((m) => m.contact_id === contactId).map((m) => m.group_id));
    return options.groups.filter((g) => ids.has(g.id));
  }, [options, contactId]);
  const contactDeals = useMemo(() => options?.deals.filter((d) => d.contact_id === contactId) ?? [], [options, contactId]);

  function pickContact(id: string) {
    setContactId(id);
    setGroupId(NONE);
    setDealId(NONE);
    setLessons("0");
  }

  function pickGroup(id: string) {
    setGroupId(id);
    // Default: one month of lessons of the group's course.
    const g = options?.groups.find((x) => x.id === id);
    setLessons(String(id === NONE ? 0 : (g?.lessons_per_month ?? 0)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = payment
        ? await updatePayment(payment.id, { amount_kzt: Number(amount), method: method as (typeof PAYMENT_METHODS)[number], note })
        : await createPayment({
            contact_id: contactId,
            group_id: groupId === NONE ? "" : groupId,
            deal_id: dealId === NONE ? "" : dealId,
            amount_kzt: Number(amount),
            method: method as (typeof PAYMENT_METHODS)[number],
            lessons_added: Number(lessons),
            paid_at: almatyInputToIso(paidAt),
            note,
          });
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(payment ? t("updated") : t("created"));
      setOpen(false);
    });
  }

  const methodOptions = PAYMENT_METHODS.map((m) => ({ value: m, label: tenum(m) }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{payment ? t("edit") : t("new")}</DialogTitle>
          {payment && <DialogDescription>{t("editHint")}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          {!payment && options && (
            <>
              <div className="grid gap-1.5">
                <Label>{t("contact")}</Label>
                <ContactCombobox
                  contacts={options.contacts}
                  value={contactId}
                  onChange={pickContact}
                  placeholder={t("selectContact")}
                  searchPlaceholder={t("searchContact")}
                  emptyText={t("noContactFound")}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label>{t("group")}</Label>
                  <SimpleSelect
                    value={groupId}
                    onValueChange={pickGroup}
                    disabled={!contactId}
                    placeholder={contactId ? t("noGroup") : t("pickContactFirst")}
                    options={[{ value: NONE, label: t("noGroup") }, ...contactGroups.map((g) => ({ value: g.id, label: g.name }))]}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>{t("deal")}</Label>
                  <SimpleSelect
                    value={dealId}
                    onValueChange={setDealId}
                    disabled={!contactId}
                    placeholder={t("noDeal")}
                    options={[{ value: NONE, label: t("noDeal") }, ...contactDeals.map((d) => ({ value: d.id, label: d.title }))]}
                  />
                </div>
              </div>
              {contactId && contactGroups.length === 0 && <p className="-mt-1 text-xs text-muted-foreground">{t("contactHasNoGroups")}</p>}
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="pay-amount">{t("amount")}</Label>
              <Input id="pay-amount" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("method")}</Label>
              <SimpleSelect value={method} onValueChange={setMethod} options={methodOptions} />
            </div>
          </div>

          {!payment && (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="pay-lessons">{t("lessonsAdded")}</Label>
                <Input
                  id="pay-lessons"
                  type="number"
                  min={0}
                  value={lessons}
                  onChange={(e) => setLessons(e.target.value)}
                  disabled={groupId === NONE}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pay-date">{t("paidAt")}</Label>
                <Input id="pay-date" type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} required />
              </div>
              {groupId !== NONE && <p className="col-span-2 -mt-1 text-xs text-muted-foreground">{t("lessonsHint")}</p>}
            </div>
          )}

          <div className="grid gap-1.5">
            <Label htmlFor="pay-note">{t("note")}</Label>
            <Textarea id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={pending || (!payment && !contactId)}>
              {tc("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
