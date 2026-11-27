"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createContact, updateContact } from "@/app/[locale]/(app)/contacts/actions";
import { OptionSelect } from "./option-select";
import { SOURCES, STATUSES, type ContactRow, type OwnerRow, type Source, type Status } from "./constants";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present = edit mode, absent = create mode. */
  contact?: ContactRow;
  owners: OwnerRow[];
  /** Only head/admin can choose the owner. */
  canPickOwner: boolean;
};

/** Create / edit dialog. The form is mounted only while open, so its state resets every time. */
export function ContactFormDialog({ open, onOpenChange, contact, owners, canPickOwner }: Props) {
  const t = useTranslations("contacts");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contact ? t("form.editTitle") : t("form.createTitle")}</DialogTitle>
          <DialogDescription>{t("form.description")}</DialogDescription>
        </DialogHeader>
        {open && <ContactForm contact={contact} owners={owners} canPickOwner={canPickOwner} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function ContactForm({ contact, owners, canPickOwner, onDone }: Pick<Props, "contact" | "owners" | "canPickOwner"> & { onDone: () => void }) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const ts = useTranslations("enums.source");
  const tst = useTranslations("enums.contactStatus");
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  const [form, setForm] = useState({
    full_name: contact?.full_name ?? "",
    phone: contact?.phone ?? "",
    email: contact?.email ?? "",
    source: (contact?.source ?? "other") as Source,
    status: (contact?.status ?? "lead") as Status,
    telegram_username: contact?.telegram_username ?? "",
    birth_date: contact?.birth_date ?? "",
    notes: contact?.notes ?? "",
    owner_id: contact?.owner_id ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const payload = { ...form, owner_id: form.owner_id || null };
      const res = contact ? await updateContact(contact.id, payload) : await createContact(payload);
      if (res.ok) {
        toast.success(contact ? tc("saved") : tc("created"));
        onDone();
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(te(res.error));
      }
    });
  }

  const fieldError = (name: string) =>
    errors[name]?.[0] === "invalidEmail" ? te("invalidEmail") : errors[name] ? te("required") : null;

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="cf-name">{t("fields.fullName")} *</Label>
        <Input id="cf-name" value={form.full_name} onChange={(e) => set("full_name", e.target.value)} aria-invalid={!!errors.full_name} autoFocus />
        {fieldError("full_name") && <p className="text-xs text-destructive">{fieldError("full_name")}</p>}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cf-phone">{tc("phone")}</Label>
        <Input id="cf-phone" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+7 777 000 00 00" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cf-email">{tc("email")}</Label>
        <Input id="cf-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email} />
        {fieldError("email") && <p className="text-xs text-destructive">{fieldError("email")}</p>}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cf-source">{t("fields.source")}</Label>
        <OptionSelect id="cf-source" value={form.source} onValueChange={(v) => set("source", v as Source)} options={SOURCES.map((s) => ({ value: s, label: ts(s) }))} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cf-status">{tc("status")}</Label>
        <OptionSelect id="cf-status" value={form.status} onValueChange={(v) => set("status", v as Status)} options={STATUSES.map((s) => ({ value: s, label: tst(s) }))} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cf-tg">{t("fields.telegram")}</Label>
        <Input id="cf-tg" value={form.telegram_username} onChange={(e) => set("telegram_username", e.target.value)} placeholder="@username" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cf-birth">{t("fields.birthDate")}</Label>
        <Input id="cf-birth" type="date" value={form.birth_date} onChange={(e) => set("birth_date", e.target.value)} aria-invalid={!!errors.birth_date} />
      </div>
      {canPickOwner && (
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="cf-owner">{tc("owner")}</Label>
          <OptionSelect
            id="cf-owner"
            value={form.owner_id || null}
            onValueChange={(v) => set("owner_id", v)}
            placeholder={t("fields.ownerMe")}
            options={owners.map((o) => ({ value: o.id, label: o.full_name }))}
          />
        </div>
      )}
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="cf-notes">{tc("notes")}</Label>
        <Textarea id="cf-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} />
      </div>
      <DialogFooter className="sm:col-span-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {tc("cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {tc("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
