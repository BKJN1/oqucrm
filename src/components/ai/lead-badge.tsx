"use client";

import { useLocale, useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AiMetaLine, useAiErrorText, useAiInsight } from "./api";
import type { LeadOutput } from "@/lib/ai/schemas";

const COLORS = {
  hot: { dot: "bg-red-500", text: "text-red-600 dark:text-red-400", box: "border-red-500/30 bg-red-500/10" },
  warm: { dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400", box: "border-amber-500/30 bg-amber-500/10" },
  cold: { dot: "bg-sky-500", text: "text-sky-600 dark:text-sky-400", box: "border-sky-500/30 bg-sky-500/10" },
} as const;

/** hot / warm / cold lead badge. Cached per last message id, so a list of conversations costs one call per new message. */
export function AiLeadBadge({ conversationId, compact }: { conversationId: string; compact?: boolean }) {
  const t = useTranslations("ai.lead");
  const errorText = useAiErrorText();
  const locale = useLocale();
  const { data, error, loading, regenerate } = useAiInsight<LeadOutput>("/api/ai/lead", { conversationId, locale }, compact);

  if (!data) {
    if (loading) return <span className="text-xs text-muted-foreground">{compact ? "…" : t("analyzing")}</span>;
    return compact ? null : <span className="text-xs text-muted-foreground">{errorText(error ?? "aiUnavailable")}</span>;
  }
  const { temperature, intent, reason, next_action } = data.output;
  const c = COLORS[temperature];

  if (compact) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex cursor-default items-center gap-1 text-xs" />}>
            <span className={`size-2 rounded-full ${c.dot}`} />
            <span className={`font-medium ${c.text}`}>{t(`temperature.${temperature}`)}</span>
          </TooltipTrigger>
          <TooltipContent>
            <div className="flex flex-col gap-1">
              <span>{reason}</span>
              <span className="opacity-80">{t("nextAction")}: {next_action}</span>
              <span className="opacity-60">{t(`intent.${intent}`)}</span>
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <div className={`flex flex-col gap-1.5 rounded-lg border p-3 text-sm ${c.box}`}>
      <div className="flex items-center gap-2">
        <Sparkles className="size-3.5 text-muted-foreground" />
        <span className={`size-2 rounded-full ${c.dot}`} />
        <span className={`font-semibold ${c.text}`}>{t(`temperature.${temperature}`)}</span>
        <span className="text-xs text-muted-foreground">· {t(`intent.${intent}`)}</span>
      </div>
      <p>{reason}</p>
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground">{t("nextAction")}:</span> {next_action}
      </p>
      <AiMetaLine createdAt={data.createdAt} status={data.status} model={data.model} onRegenerate={regenerate} loading={loading} />
    </div>
  );
}
