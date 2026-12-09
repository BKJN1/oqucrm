"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ExternalLink, Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AiExtractDealPanel } from "@/components/ai";
import { DealFormDialog } from "@/components/deals/deal-form-dialog";
import type { CourseOption, StageRow } from "@/components/deals/types";
import { InvoicePanel } from "./invoice-panel";
import type { ContactInfo, ConversationItem, DealItem, GroupOption, InvoiceItem } from "./types";

const STAGE_CODES = ["new", "trial_booked", "trial_done", "paid", "lost"];

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-right font-medium">{value || "—"}</dd>
    </div>
  );
}

export function ContactPanel({
  conversation,
  contact,
  deals,
  invoices,
  groups,
  stages,
  courses,
}: {
  conversation: ConversationItem;
  contact: ContactInfo | null;
  deals: DealItem[];
  invoices: InvoiceItem[];
  groups: GroupOption[];
  stages: StageRow[];
  courses: CourseOption[];
}) {
  const t = useTranslations("inbox");
  const ts = useTranslations("enums.source");
  const tstage = useTranslations("enums.stage");
  const tlang = useTranslations("enums.language");
  const tc = useTranslations("common");
  const [dealOpen, setDealOpen] = useState(false);

  return (
    <div className="flex min-h-0 flex-col gap-5 overflow-y-auto p-4">
      <h2 className="text-sm font-semibold">{t("contact.title")}</h2>
      {contact ? (
        <>
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
              {contact.fullName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate font-semibold">{contact.fullName}</div>
              {contact.telegramUsername && <div className="truncate text-xs text-muted-foreground">@{contact.telegramUsername}</div>}
            </div>
          </div>
          <dl className="space-y-2">
            <Row label={tc("phone")} value={contact.phone} />
            <Row label={t("contact.source")} value={ts.has(contact.source) ? ts(contact.source) : contact.source} />
            <Row label={t("contact.language")} value={contact.languageCode && tlang.has(contact.languageCode) ? tlang(contact.languageCode) : contact.languageCode} />
            <Row label={t("contact.owner")} value={contact.ownerName} />
          </dl>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/contacts/${contact.id}`} />}>
            <ExternalLink /> {t("contact.openContact")}
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("contact.noAccess")}</p>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t("contact.deals")}</h3>
          {contact && (
            <Button variant="ghost" size="xs" onClick={() => setDealOpen(true)}>
              <Plus /> {t("contact.createDeal")}
            </Button>
          )}
        </div>
        {deals.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("contact.noDeals")}</p>
        ) : (
          <ul className="space-y-2">
            {deals.map((d) => (
              <li key={d.id} className="rounded-lg border p-2.5 text-sm">
                <Link href={`/deals/${d.id}`} className="block truncate font-medium hover:underline">{d.title}</Link>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge variant="secondary">{d.stageCode && STAGE_CODES.includes(d.stageCode) ? tstage(d.stageCode) : d.stageName}</Badge>
                  {d.amountKzt > 0 && <span className="text-xs text-muted-foreground">{tc("currency", { amount: d.amountKzt.toLocaleString("ru-RU") })}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Button variant="link" size="xs" className="px-0" nativeButton={false} render={<Link href="/deals" />}>
          {t("contact.openDeals")}
        </Button>
        {contact && (
          <DealFormDialog
            open={dealOpen}
            onOpenChange={setDealOpen}
            stages={stages}
            contacts={[{ value: contact.id, label: contact.fullName }]}
            courses={courses}
            owners={null}
            defaultContactId={contact.id}
            defaultStageId={stages.find((s) => s.code === "new")?.id}
          />
        )}
      </section>

      {contact && <InvoicePanel contactId={contact.id} conversationId={conversation.id} deals={deals} groups={groups} invoices={invoices} />}

      {contact && <AiExtractDealPanel conversationId={conversation.id} contactId={contact.id} />}
    </div>
  );
}
