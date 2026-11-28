"use client";

import { useEffect, useState } from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shape returned by the /api/ai/* JSON routes (see InsightResult in src/lib/ai/insights.ts). */
export type AiResult<T> = { output: T; status: "ok" | "fallback"; model: string; createdAt: string; cached: boolean };
export type PostResult<T> = { ok: true; data: T } | { ok: false; error: string };

// Tiny client-side queue: a list of 30 lead badges must not fire 30 requests at once.
let active = 0;
const waiting: (() => void)[] = [];
async function queued<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 2) await new Promise<void>((r) => waiting.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

export async function aiPost<T>(path: string, body: unknown, useQueue = false): Promise<PostResult<T>> {
  const call = async (): Promise<PostResult<T>> => {
    try {
      const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: (json as { error?: string }).error ?? "aiUnavailable" };
      return { ok: true, data: json as T };
    } catch {
      return { ok: false, error: "aiUnavailable" };
    }
  };
  return useQueue ? queued(call) : call();
}

/**
 * Loads an AI insight when the component mounts (or the body changes); `regenerate()` forces a fresh one.
 * `loading` is derived (not set inside the effect) so React never renders a stale conversation's data.
 */
export function useAiInsight<T>(path: string, body: Record<string, unknown>, useQueue = false) {
  const bodyJson = JSON.stringify(body);
  const [req, setReq] = useState({ n: 0, force: false, forBody: "" });
  const key = `${path}|${bodyJson}|${req.n}`;
  const [state, setState] = useState<{ key: string; bodyJson: string; res: PostResult<AiResult<T>> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const force = req.force && req.forBody === bodyJson;
    aiPost<AiResult<T>>(path, { ...JSON.parse(bodyJson), force }, useQueue).then((res) => {
      if (!cancelled) setState({ key, bodyJson, res });
    });
    return () => {
      cancelled = true;
    };
  }, [path, bodyJson, req, key, useQueue]);

  const sameBody = state?.bodyJson === bodyJson;
  return {
    data: sameBody && state?.res.ok ? state.res.data : null,
    error: state?.key === key && !state.res.ok ? state.res.error : null,
    loading: state?.key !== key,
    regenerate: () => setReq((r) => ({ n: r.n + 1, force: true, forBody: bodyJson })),
  };
}

/** Translates an API error code; rate limit has its own text, unknown codes become "AI is unavailable". */
export function useAiErrorText() {
  const t = useTranslations("ai");
  const te = useTranslations("errors");
  return (code: string) => {
    if (code === "rateLimited") return t("rateLimited");
    if (code === "forbidden" || code === "notFound" || code === "validation") return te(code);
    return te("aiUnavailable");
  };
}

/** "AI · 5 minutes ago [demo|template] [Regenerate]" - shown under every AI result. */
export function AiMetaLine({
  createdAt,
  status,
  model,
  onRegenerate,
  loading,
}: {
  createdAt: string;
  status: string;
  model?: string;
  onRegenerate?: () => void;
  loading?: boolean;
}) {
  const t = useTranslations("ai");
  const format = useFormatter();
  // Ticks every 15 s; a result created after the page loaded must read "now", not "in 9 seconds".
  const now = useNow({ updateInterval: 15_000 });
  const created = new Date(createdAt);
  const tag = status === "fallback" ? t("tagFallback") : model === "mock" ? t("tagDemo") : null;
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span>{t("meta", { time: format.relativeTime(created, created > now ? created : now) })}</span>
      {tag && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide">{tag}</span>}
      {onRegenerate && (
        <Button type="button" variant="ghost" size="xs" onClick={onRegenerate} disabled={loading}>
          <RefreshCw className={loading ? "animate-spin" : ""} />
          {t("regenerate")}
        </Button>
      )}
    </div>
  );
}
