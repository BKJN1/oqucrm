"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Info, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { createDealFromAi, updateContactFromAi } from "@/lib/ai/actions";
import { AiMetaLine, useAiErrorText, useAiInsight } from "./api";
import type { ExtractOutput } from "@/lib/ai/schemas";

/** Side panel: fields the AI found in the chat (with the quote as evidence) + two buttons that really change data. */
export function AiExtractDealPanel({ conversationId, contactId }: { conversationId: string; contactId: string }) {
  const t = useTranslations("ai.extract");
  const tAi = useTranslations("ai");
  const te = useTranslations("errors");
  const format = useFormatter();
  const errorText = useAiErrorText();
  const { data, error, loading, regenerate } = useAiInsight<ExtractOutput>("/api/ai/extract", { conversationId });
  const [pending, start] = useTransition();
  const [done, setDone] = useState<{ deal?: boolean; contact?: boolean }>({});

  const o = data?.output;
  const rows = o
    ? [
        { key: "course", value: o.course_name, ev: ["course_name", "course_id"] },
        { key: "child_age", value: o.child_age != null ? String(o.child_age) : null, ev: ["child_age"] },
        { key: "budget_kzt", value: o.budget_kzt != null ? format.number(o.budget_kzt) + " ₸" : null, ev: ["budget_kzt"] },
        { key: "preferred_days", value: o.preferred_days.length ? o.preferred_days.map((d) => tAi(`days.${d}`)).join(", ") : null, ev: ["preferred_days"] },
        { key: "preferred_time", value: o.preferred_time ? tAi(`times.${o.preferred_time}`) : null, ev: ["preferred_time"] },
        { key: "contact_phone", value: o.contact_phone, ev: ["contact_phone"] },
      ]
    : [];

  function createDeal() {
    if (!o) return;
    start(async () => {
      const res = await createDealFromAi({
        contactId,
        courseId: o.course_id,
        courseName: o.course_name,
        trialRequested: o.preferred_time != null,
      });
      if (res.ok) {
        setDone((d) => ({ ...d, deal: true }));
        toast.success(t("dealCreated"));
      } else toast.error(te(res.error as "unknown"));
    });
  }

  function updateContact() {
    if (!o) return;
    start(async () => {
      const res = await updateContactFromAi({
        contactId,
        phone: o.contact_phone,
        childAge: o.child_age,
        budgetKzt: o.budget_kzt,
        preferredDays: o.preferred_days,
        preferredTime: o.preferred_time,
      });
      if (res.ok) {
        setDone((d) => ({ ...d, contact: true }));
        toast.success(t("contactUpdated"));
      } else toast.error(te(res.error as "unknown"));
    });
  }

  const canUpdate = !!o && (o.contact_phone || o.child_age != null || o.budget_kzt != null || o.preferred_days.length > 0 || o.preferred_time);

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <Sparkles className="size-4 text-primary" />
        {t("title")}
      </div>
      {!data && loading && <Skeleton className="h-32 w-full" />}
      {!data && !loading && <p className="text-muted-foreground">{errorText(error ?? "aiUnavailable")}</p>}
      {o && data && (
        <>
          <TooltipProvider>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              {rows.map((r) => {
                const quote = o.evidence.find((e) => r.ev.includes(e.field))?.quote;
                return (
                  <div key={r.key} className="contents">
                    <dt className="text-muted-foreground">{t(`fields.${r.key}`)}</dt>
                    <dd className="flex items-center gap-1.5">
                      {r.value ? <span className="font-medium">{r.value}</span> : <span className="text-muted-foreground">{t("notFound")}</span>}
                      {quote && (
                        <Tooltip>
                          <TooltipTrigger render={<span className="cursor-help text-muted-foreground" aria-label={t("evidence")} />}>
                            <Info className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("evidence")}: «{quote}»
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </TooltipProvider>
          {o.missing_fields.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("missing")}: {o.missing_fields.map((f) => t(`fields.${f}`)).join(", ")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={createDeal} disabled={pending || done.deal}>
              {done.deal ? t("dealDone") : t("createDeal")}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={updateContact} disabled={pending || done.contact || !canUpdate}>
              {done.contact ? t("contactDone") : t("updateContact")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("confirmHint")}</p>
          <AiMetaLine createdAt={data.createdAt} status={data.status} model={data.model} onRegenerate={regenerate} loading={loading} />
        </>
      )}
    </div>
  );
}
