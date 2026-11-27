import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { PlusIcon, TrendingDownIcon, TrendingUpIcon, WalletIcon } from "lucide-react";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { almatyDate, dayStartIso, monthStart } from "@/components/school/dates";
import { PaymentDialog } from "@/components/school/payment-dialog";
import { loadPaymentOptions } from "@/components/school/payment-options";
import { PaymentRowActions } from "@/components/school/payment-row-actions";
import { PaymentsFilters } from "@/components/school/payments-filters";
import { embedded, filteredPayments, parseFilters } from "@/components/school/payment-query";

const LIMIT = 200;

type PaymentRow = {
  id: string;
  paid_at: string;
  amount_kzt: number;
  method: string;
  lessons_added: number;
  note: string | null;
  contact_id: string;
  group_id: string | null;
  contacts: unknown;
  groups: unknown;
  profiles: unknown;
};

export default async function PaymentsPage({ params, searchParams }: PageProps<"/[locale]/payments">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const filters = parseFilters(await searchParams);

  const t = await getTranslations("payments");
  const tc = await getTranslations("common");
  const tenum = await getTranslations("enums.paymentMethod");
  const format = await getFormatter();
  const supabase = await createClient();

  // Monthly revenue (independent of filters): this month vs last month, Almaty time.
  const today = almatyDate();
  const thisStart = monthStart(today);
  const lastStart = monthStart(today, 1);

  const [{ data: rows }, { data: sums }, { data: recent }, { data: groups }, options] = await Promise.all([
    filteredPayments(supabase, filters).limit(LIMIT),
    filteredPayments(supabase, filters, "amount_kzt").limit(20000),
    supabase.from("payments").select("amount_kzt, paid_at").gte("paid_at", dayStartIso(lastStart)).limit(20000),
    supabase.from("groups").select("id, name").order("name"),
    loadPaymentOptions(),
  ]);

  const payments = (rows ?? []) as unknown as PaymentRow[];
  const total = ((sums ?? []) as unknown as { amount_kzt: number }[]).reduce((s, p) => s + p.amount_kzt, 0);
  const count = (sums ?? []).length;

  let thisMonth = 0;
  let lastMonth = 0;
  for (const p of recent ?? []) {
    if (p.paid_at >= dayStartIso(thisStart)) thisMonth += p.amount_kzt;
    else lastMonth += p.amount_kzt;
  }
  const change = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : null;

  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
  const exportHref = `/${locale}/payments/export${qs ? `?${qs}` : ""}`;
  const money = (n: number) => tc("currency", { amount: format.number(n) });

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <PaymentDialog
            options={options}
            trigger={
              <Button>
                <PlusIcon /> {t("new")}
              </Button>
            }
          />
        }
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <WalletIcon className="size-4" /> {t("revenue.title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="text-xs text-muted-foreground">{t("revenue.thisMonth")}</div>
            <div className="text-2xl font-semibold">{money(thisMonth)}</div>
            {change !== null && (
              <div className={`mt-1 flex items-center gap-1 text-xs ${change >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {change >= 0 ? <TrendingUpIcon className="size-3.5" /> : <TrendingDownIcon className="size-3.5" />}
                {change > 0 ? "+" : ""}
                {change}% {t("revenue.change")}
              </div>
            )}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{t("revenue.lastMonth")}</div>
            <div className="text-2xl font-semibold text-muted-foreground">{money(lastMonth)}</div>
          </div>
        </CardContent>
      </Card>

      <PaymentsFilters initial={filters} groups={groups ?? []} exportHref={exportHref} />

      {payments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-16 text-center">
          <WalletIcon className="size-8 text-muted-foreground" />
          <p className="font-medium">{t("empty")}</p>
          <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      ) : (
        <>
          <div className="rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("contact")}</TableHead>
                  <TableHead className="text-right">{t("amount")}</TableHead>
                  <TableHead>{t("method")}</TableHead>
                  <TableHead className="hidden md:table-cell">{t("group")}</TableHead>
                  <TableHead className="hidden md:table-cell text-right">{t("lessonsAdded")}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t("createdBy")}</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => {
                  const contact = embedded<{ full_name: string }>(p.contacts);
                  const group = embedded<{ name: string }>(p.groups);
                  const author = embedded<{ full_name: string }>(p.profiles);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap">{format.dateTime(new Date(p.paid_at), { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                      <TableCell className="font-medium">{contact?.full_name ?? "—"}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{money(p.amount_kzt)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{tenum(p.method as "cash" | "card" | "kaspi" | "transfer")}</Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {group && p.group_id ? (
                          <Link href={`/groups/${p.group_id}`} className="hover:underline">
                            {group.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums md:table-cell">{p.lessons_added || "—"}</TableCell>
                      <TableCell className="hidden lg:table-cell">{author?.full_name ?? "—"}</TableCell>
                      <TableCell>
                        <PaymentRowActions
                          payment={{ id: p.id, amount_kzt: p.amount_kzt, method: p.method, note: p.note }}
                          canEdit={isHeadOrAdmin(user)}
                          canDelete={user.role === "admin"}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2} className="font-medium">
                    {t("total")} · {t("count", { count })}
                  </TableCell>
                  <TableCell className="text-right text-base font-semibold tabular-nums">{money(total)}</TableCell>
                  <TableCell colSpan={5} />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          {count > LIMIT && <p className="mt-2 text-xs text-muted-foreground">{t("limitNote", { count: LIMIT })}</p>}
        </>
      )}
    </>
  );
}
