import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SourceBadge } from "./badges";
import type { ContactRow } from "./constants";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{children || "—"}</dd>
    </div>
  );
}

/** Left card on the detail page: contact fields. */
export function ContactInfoCard({ contact }: { contact: ContactRow }) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const format = useFormatter();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("info")}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-3">
          <Field label={tc("phone")}>{contact.phone}</Field>
          <Field label={tc("email")}>{contact.email}</Field>
          <Field label={t("fields.source")}>
            <SourceBadge source={contact.source} />
          </Field>
          <Field label={t("fields.telegram")}>{contact.telegram_username}</Field>
          <Field label={t("fields.birthDate")}>
            {contact.birth_date && format.dateTime(new Date(`${contact.birth_date}T00:00:00`), { dateStyle: "long" })}
          </Field>
          <Field label={tc("owner")}>{contact.owner?.full_name}</Field>
          <Field label={tc("createdAt")}>{format.dateTime(new Date(contact.created_at), { dateStyle: "medium", timeStyle: "short" })}</Field>
          {contact.notes && (
            <Field label={tc("notes")}>
              <span className="whitespace-pre-wrap">{contact.notes}</span>
            </Field>
          )}
        </dl>
      </CardContent>
    </Card>
  );
}
