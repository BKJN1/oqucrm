import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DealActions } from "@/components/deals/deal-actions";
import { DealNotes, type NoteRow } from "@/components/deals/deal-notes";
import { DealTasks } from "@/components/deals/deal-tasks";
import { DEAL_SELECT, daysSince, stageDotClass, type DealRow, type StageRow } from "@/components/deals/types";
import { TASK_SELECT, type TaskRow } from "@/components/tasks/types";
import { cn } from "@/lib/utils";
import { loadFormOptions, serverNow } from "../form-options";

export default async function DealDetailPage({ params }: PageProps<"/[locale]/deals/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("deals");
  const tc = await getTranslations("common");
  const te = await getTranslations("enums");
  const format = await getFormatter();
  const supabase = await createClient();
  const headOrAdmin = isHeadOrAdmin(user);

  // A malformed id would make Postgres throw; treat it as "not found".
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [dealRes, stagesRes, notesRes, tasksRes, options] = await Promise.all([
    supabase.from("deals").select(DEAL_SELECT).eq("id", id).maybeSingle(),
    supabase.from("pipeline_stages").select("id, code, name, position, color, is_won, is_lost").order("position"),
    supabase
      .from("notes")
      .select("id, body, created_at, author_id, author:profiles!author_id(full_name)")
      .eq("deal_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("tasks").select(TASK_SELECT).eq("deal_id", id).order("done").order("due_at", { nullsFirst: false }),
    loadFormOptions(headOrAdmin),
  ]);

  const deal = dealRes.data as unknown as DealRow | null;
  if (!deal) notFound();
  const stages = (stagesRes.data ?? []) as StageRow[];
  const stage = stages.find((s) => s.id === deal.stage_id);
  const nowMs = serverNow();

  const stageName = stage ? (stage.code && te.has(`stage.${stage.code}`) ? te(`stage.${stage.code}`) : stage.name) : "—";
  const fmtDate = (iso: string | null) => (iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—");

  const rows: [string, React.ReactNode][] = [
    [
      t("contact"),
      deal.contact ? (
        <Link href={`/contacts/${deal.contact.id}`} className="font-medium hover:underline">
          {deal.contact.full_name}
        </Link>
      ) : (
        "—"
      ),
    ],
    [t("course"), deal.course?.name ?? "—"],
    [
      t("stage"),
      <span key="stage" className="inline-flex items-center gap-1.5">
        <span className={cn("size-2 rounded-full", stageDotClass(stage?.color ?? "slate"))} />
        {stageName}
      </span>,
    ],
    [t("amount"), tc("currency", { amount: format.number(deal.amount_kzt) })],
    [t("trialAt"), fmtDate(deal.trial_at)],
    [t("owner"), deal.owner?.full_name ?? "—"],
    [t("daysInStage"), t("days", { count: daysSince(deal.stage_changed_at, nowMs) })],
    [tc("createdAt"), fmtDate(deal.created_at)],
  ];
  if (deal.closed_at) rows.push([t("closedAt"), fmtDate(deal.closed_at)]);
  if (deal.lost_reason) rows.push([t("lostReason"), deal.lost_reason]);

  return (
    <>
      <Button variant="ghost" size="sm" className="mb-2" nativeButton={false} render={<Link href="/deals" />}>
        <ArrowLeftIcon />
        {t("backToDeals")}
      </Button>
      <PageHeader title={deal.title} />
      <div className="mb-6">
        <DealActions
          deal={deal}
          stages={stages}
          contacts={options.contacts}
          courses={options.courses}
          owners={options.owners}
          canDelete={headOrAdmin}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{tc("details")}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("tasksTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <DealTasks dealId={deal.id} tasks={(tasksRes.data ?? []) as unknown as TaskRow[]} nowMs={nowMs} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{tc("notes")}</CardTitle>
          </CardHeader>
          <CardContent>
            <DealNotes
              dealId={deal.id}
              notes={(notesRes.data ?? []) as unknown as NoteRow[]}
              userId={user.id}
              canModerate={headOrAdmin}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
