"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AiMetaLine, useAiErrorText } from "./api";

/** Streams a draft reply into the composer. The manager edits and sends it - nothing is sent automatically. */
export function AiReplyButton({ conversationId, onText, disabled }: { conversationId: string; onText: (fullText: string) => void; disabled?: boolean }) {
  const t = useTranslations("ai.reply");
  const errorText = useAiErrorText();
  const [busy, setBusy] = useState(false);
  const [meta, setMeta] = useState<{ conversationId: string; status: string; createdAt: string; model: string } | null>(null);
  const hasRun = meta?.conversationId === conversationId;

  async function generate() {
    setBusy(true);
    try {
      const res = await fetch("/api/ai/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId, force: hasRun }),
      });
      if (!res.ok || !res.body) {
        const json = await res.json().catch(() => ({}));
        toast.error(errorText((json as { error?: string }).error ?? "aiUnavailable"));
        return;
      }
      const status = res.headers.get("x-ai-status") ?? "ok";
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        onText(text);
      }
      setMeta({ conversationId, status: status === "fallback" ? "fallback" : "ok", createdAt: res.headers.get("x-ai-created-at") ?? new Date().toISOString(), model: res.headers.get("x-ai-model") ?? "" });
      if (status === "fallback") toast.info(t("fallbackUsed"));
    } catch {
      toast.error(errorText("aiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="sm" onClick={generate} disabled={disabled || busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
        {busy ? t("generating") : hasRun ? t("regenerate") : t("suggest")}
      </Button>
      {hasRun && meta && <AiMetaLine createdAt={meta.createdAt} status={meta.status} model={meta.model} />}
    </div>
  );
}
