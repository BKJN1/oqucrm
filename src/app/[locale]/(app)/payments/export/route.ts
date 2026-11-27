import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { almatyDate } from "@/components/school/dates";
import { embedded, filteredPayments, parseFilters } from "@/components/school/payment-query";

type Row = {
  paid_at: string;
  amount_kzt: number;
  method: string;
  lessons_added: number;
  note: string | null;
  contacts: unknown;
  groups: unknown;
  profiles: unknown;
};

/** Quotes a CSV cell and neutralises spreadsheet formulas (=, +, -, @). */
function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** GET /<locale>/payments/export?from&to&method&group -> CSV of the same rows the page shows. */
export async function GET(request: Request, ctx: { params: Promise<{ locale: string }> }) {
  const { locale } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const filters = parseFilters(Object.fromEntries(new URL(request.url).searchParams));
  const t = await getTranslations({ locale, namespace: "payments" });
  const tenum = await getTranslations({ locale, namespace: "enums.paymentMethod" });

  const supabase = await createClient();
  const { data, error } = await filteredPayments(supabase, filters).limit(20000);
  if (error) return new Response("Error", { status: 500 });

  const header = [t("date"), t("contact"), t("amount"), t("method"), t("group"), t("lessonsAdded"), t("createdBy"), t("note")];
  const lines = [header.map(cell).join(",")];
  for (const p of (data ?? []) as unknown as Row[]) {
    lines.push(
      [
        p.paid_at,
        embedded<{ full_name: string }>(p.contacts)?.full_name,
        p.amount_kzt,
        tenum(p.method as "cash" | "card" | "kaspi" | "transfer"),
        embedded<{ name: string }>(p.groups)?.name,
        p.lessons_added,
        embedded<{ full_name: string }>(p.profiles)?.full_name,
        p.note,
      ]
        .map(cell)
        .join(","),
    );
  }

  // BOM so Excel opens UTF-8 (Cyrillic / Kazakh) correctly.
  return new Response(`﻿${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payments-${almatyDate()}.csv"`,
    },
  });
}
