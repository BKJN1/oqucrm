"use client";

import { useLocale, useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AiMetaLine, useAiErrorText, useAiInsight } from "./api";
import type { SummaryOutput } from "@/lib/ai/schemas";

const RISK_VARIANT = { low: "secondary", medium: "outline", high: "destructive" } as const;

/** Contact card block: 3 bullets + churn risk with the facts behind it (lessons left, attendance, payments). */
export function AiContactSummary({ contactId }: { contactId: string }) {
  const t = useTranslations("ai.summary");
  const errorText = useAiErrorText();
  const locale = useLocale();
  const { data, error, loading, regenerate } = useAiInsight<SummaryOutput>("/api/ai/summary", { contactId, locale });

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <Sparkles className="size-4 text-primary" />
        {t("title")}
      </div>
      {!data && loading && <Skeleton className="h-20 w-full" />}
      {!data && !loading && <p className="text-muted-foreground">{errorText(error ?? "aiUnavailable")}</p>}
      {data && (
        <>
          <ul className="list-disc space-y-1 pl-5">
            {data.output.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground">{t("churnRisk")}:</span>
            <Badge variant={RISK_VARIANT[data.output.churn_risk]}>{t(`risk.${data.output.churn_risk}`)}</Badge>
            {data.output.signals.map((s, i) => (
              <Badge key={i} variant="outline" className="font-normal">
                {s}
              </Badge>
            ))}
          </div>
          <AiMetaLine createdAt={data.createdAt} status={data.status} model={data.model} onRegenerate={regenerate} loading={loading} />
        </>
      )}
    </div>
  );
}
