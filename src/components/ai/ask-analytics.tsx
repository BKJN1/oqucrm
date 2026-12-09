"use client";

import { useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AiMetaLine, aiPost, useAiErrorText } from "./api";
import type { QueryId } from "@/lib/ai/schemas";

type AskResponse = {
  mapping: { query_id: QueryId; from: string; to: string };
  result: { status: "ok"; rows: Record<string, string | number | null>[]; value: number | null } | { status: "unavailable" } | { status: "unsupported" };
  meta: { status: string; model: string; createdAt: string; cached: boolean };
};

const EXAMPLES = ["example1", "example2", "example3", "example4"] as const;

/** Ask a question in plain language; the model only picks a predefined query id + period, the server runs the SQL function. */
export function AiAskAnalytics() {
  const t = useTranslations("ai.ask");
  const locale = useLocale();
  const format = useFormatter();
  const errorText = useAiErrorText();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ asked: string; data: AskResponse } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function ask(q: string, force = false) {
    const text = q.trim();
    if (text.length < 2) return;
    setError(null);
    start(async () => {
      const res = await aiPost<AskResponse>("/api/ai/ask", { question: text, locale, force });
      if (res.ok) setAnswer({ asked: text, data: res.data });
      else setError(res.error);
    });
  }

  const date = (iso: string) => format.dateTime(new Date(`${iso}T00:00:00`), { dateStyle: "medium" });

  function sentence(a: AskResponse): string {
    const { query_id, from, to } = a.mapping;
    const period = { from: date(from), to: date(to) };
    if (a.result.status === "unsupported" || query_id === "unsupported") return t("unsupported");
    if (a.result.status === "unavailable") return t("unavailable");
    const rows = a.result.rows;
    if (rows.length === 0) return t("empty");
    const v = a.result.value;
    switch (query_id) {
      case "count_trials":
      case "new_leads":
        return t(`answer.${query_id}`, { ...period, value: v != null ? format.number(v) : "-" });
      case "conversion_rate": {
        const pct = v == null ? "-" : `${format.number(v <= 1 ? v * 100 : v, { maximumFractionDigits: 1 })}%`;
        return t("answer.conversion_rate", { ...period, value: pct });
      }
      case "revenue_by_course":
        return t("answer.revenue_by_course", { ...period, count: rows.length });
      default:
        return t("answer.churn_list", { count: rows.length });
    }
  }

  const showTable = answer?.data.result.status === "ok" && answer.data.result.rows.length > 0 && !(answer.data.result.rows.length === 1 && Object.keys(answer.data.result.rows[0]).length === 1);
  const rows = answer?.data.result.status === "ok" ? answer.data.result.rows : [];
  // Technical ids are not shown; the other column names are translated.
  const columns = rows[0] ? Object.keys(rows[0]).filter((c) => !c.endsWith("_id")) : [];
  const columnLabel = (c: string) => (t.has(`columns.${c}`) ? t(`columns.${c}`) : c.replaceAll("_", " "));
  const cell = (v: string | number | null) => (typeof v === "number" ? format.number(v, { maximumFractionDigits: 2 }) : (v ?? "-"));

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <Sparkles className="size-4 text-primary" />
        {t("title")}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t("placeholder")} maxLength={300} disabled={pending} />
        <Button type="submit" size="default" disabled={pending || question.trim().length < 2}>
          {pending ? <Loader2 className="animate-spin" /> : t("ask")}
        </Button>
      </form>
      <div className="flex flex-wrap gap-1.5">
        {EXAMPLES.map((k) => (
          <Button
            key={k}
            type="button"
            variant="outline"
            size="xs"
            disabled={pending}
            onClick={() => {
              setQuestion(t(k));
              ask(t(k));
            }}
          >
            {t(k)}
          </Button>
        ))}
      </div>

      {error && <p className="text-destructive">{errorText(error)}</p>}
      {answer && (
        <div className="flex flex-col gap-2">
          <p className="text-base font-medium">{sentence(answer.data)}</p>
          {showTable && (
            <div className="max-h-72 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {columns.map((c) => (
                      <TableHead key={c}>{columnLabel(c)}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => (
                    <TableRow key={i}>
                      {columns.map((c) => (
                        <TableCell key={c}>{cell(r[c])}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {answer.data.mapping.query_id !== "unsupported" && (
            <p className="text-xs text-muted-foreground">{t("interpreted", { query: t(`queries.${answer.data.mapping.query_id}`) })}</p>
          )}
          <AiMetaLine createdAt={answer.data.meta.createdAt} status={answer.data.meta.status} model={answer.data.meta.model} onRegenerate={() => ask(answer.asked, true)} loading={pending} />
        </div>
      )}
    </div>
  );
}
