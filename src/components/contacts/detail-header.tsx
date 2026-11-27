"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { deleteContact } from "@/app/[locale]/(app)/contacts/actions";
import { StatusBadge } from "./badges";
import { ConfirmDialog } from "./confirm-dialog";
import { ContactFormDialog } from "./contact-form-dialog";
import type { ContactRow, OwnerRow } from "./constants";

/** Title row of the detail page: back link, name + status, Open chat / Edit / Delete (delete: head/admin only). */
export function ContactDetailHeader({
  contact,
  owners,
  isHead,
  conversationId,
}: {
  contact: ContactRow;
  owners: OwnerRow[];
  isHead: boolean;
  conversationId: string | null;
}) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  function confirmDelete() {
    startTransition(async () => {
      const res = await deleteContact(contact.id);
      if (res.ok) {
        toast.success(tc("deleted"));
        router.push("/contacts");
      } else {
        toast.error(te(res.error));
        setDeleting(false);
      }
    });
  }

  return (
    <div className="mb-6">
      <Link href="/contacts" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("title")}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{contact.full_name}</h1>
          <StatusBadge status={contact.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {conversationId && (
            <Link href={`/inbox?c=${conversationId}`} className={buttonVariants({ variant: "outline" })}>
              <MessageSquare /> {t("openChat")}
            </Link>
          )}
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> {tc("edit")}
          </Button>
          {isHead && (
            <Button variant="destructive" onClick={() => setDeleting(true)}>
              <Trash2 /> {tc("delete")}
            </Button>
          )}
        </div>
      </div>
      <ContactFormDialog open={editing} onOpenChange={setEditing} contact={contact} owners={owners} canPickOwner={isHead} />
      <ConfirmDialog open={deleting} onOpenChange={setDeleting} pending={pending} onConfirm={confirmDelete} />
    </div>
  );
}
