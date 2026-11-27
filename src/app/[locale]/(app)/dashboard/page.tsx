import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import {
  BellRingIcon,
  CalendarCheckIcon,
  MessageSquareIcon,
  PercentIcon,
  TriangleAlertIcon,
  UserPlusIcon,
  WalletIcon,
} from "lucide-react";
import { requireUser, isHeadOrAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AiAskAnalytics } from "@/components/ai";
import { PeriodPicker } from "@/components/dashboard/period-picker";
import { FunnelChart, LeadsPerDayChart, RevenueByCourseChart, SourceChart } from "@/components/dashboard/charts";

type Stats = {
  new_leads: number;
  deals_created: number;
  deals_won: number;
  conversion_rate: number;
  revenue: number;
  trials_booked: number;
  avg_deal_amount: number;
  overdue_tasks: number;
  unread_conversations: number;
  deals_by_stage: { stage_id: string; code: string | null; name: string; count: number; sum: number }[];
  leads_by_source: { source: string; count: number }[];
  revenue_by_course: { course_id: string; course: string; revenue: number }[];
  leads_per_day: { day: string; count: number }[];
  top_managers: { owner_id: string; name: string; won: number; revenue: number }[];
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const todayInAlmaty = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Almaty" }); // YYYY-MM-DD
const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * DAY_MS).toISOString().slice(0, 10);

/** Turns ?range=&from=&to= into a validated [from, to] pair (max 366 days). Falls back to 30 days. */
function resolvePeriod(sp: Record<string, string | string[] | undefined>) {
  const today = todayInAlmaty();
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  let range = one(sp.range) || "30d";
  let from = addDays(today, -29);
  let to = today;
  if (range === "7d") from = addDays(today, -6);
  else if (range === "month") from = `${today.slice(0, 8)}01`;
  else if (range === "custom" && DATE_RE.test(one(sp.from)) && DATE_RE.test(one(sp.to))) {
    const f = one(sp.from);
    const e = one(sp.to);
    if (f <= e && Date.parse(e) - Date.parse(f) <= 366 * DAY_MS) {
      from = f;
      to = e;
    } else range = "30d";
  } else if (range !== "30d") range = "30d";
  return { range, from, to };
}

export default async function DashboardPage({ params, searchParams }: PageProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const sp = await searchParams;
  const { range, from, to } = resolvePeriod(sp);

  const t = await getTranslations("dashboard");
  const tc = await getTranslations("common");
  const te = await getTranslations("enums");
  const format = await getFormatter();
  const money = (n: number) => tc("currency", { amount: format.number(n) });

  // RLS makes every query below personal for managers and org-wide for head/admin.
  const supabase = await createClient();
  const endOfToday = `${todayInAlmaty()}T23:59:59+05:00`;
  const [statsRes, tasksRes, convRes] = await Promise.all([
    supabase.rpc("dashboard_stats", { p_from: from, p_to: to }),
    supabase
      .from("tasks")
      .select("id, title, due_at, priority")
      .eq("done", false)
      .eq("assignee_id", user.id)
      .lte("due_at", endOfToday)
      .order("due_at")
      .limit(8),
    supabase
      .from("conversations")
      .select("id, last_message_preview, last_message_at, unread_count, contacts(full_name)")
      .order("last_message_at", { ascending: false })
      .limit(6),
  ]);
  const stats = statsRes.data as Stats | null;
  const tasks = tasksRes.data ?? [];
  const conversations = convRes.data ?? [];

  const forbidden = sp.forbidden === "1";
  const startOfToday = Date.parse(`${todayInAlmaty()}T00:00:00+05:00`);

  const kpis = [
    { href: "/contacts", icon: UserPlusIcon, label: t("kpi.newLeads"), value: String(stats?.new_leads ?? 0) },
    {
      href: "/deals",
      icon: PercentIcon,
      label: t("kpi.conversion"),
      value: `${stats?.conversion_rate ?? 0}%`,
      hint: t("kpiHint.deals", { won: stats?.deals_won ?? 0, total: stats?.deals_created ?? 0 }),
    },
    {
      href: "/payments",
      icon: WalletIcon,
      label: t("kpi.revenue"),
      value: money(stats?.revenue ?? 0),
      hint: t("kpiHint.avgDeal", { amount: money(stats?.avg_deal_amount ?? 0) }),
    },
    { href: "/deals", icon: CalendarCheckIcon, label: t("kpi.trials"), value: String(stats?.trials_booked ?? 0) },
    {
      href: "/tasks",
      icon: BellRingIcon,
      label: t("kpi.overdueTasks"),
      value: String(stats?.overdue_tasks ?? 0),
      hint: t("kpiHint.now"),
      warn: (stats?.overdue_tasks ?? 0) > 0,
    },
    {
      href: "/inbox",
      icon: MessageSquareIcon,
      label: t("kpi.unreadChats"),
      value: String(stats?.unread_conversations ?? 0),
      hint: t("kpiHint.now"),
    },
  ];

  // Translate labels on the server so chart components stay dumb.
  const funnel = (stats?.deals_by_stage ?? []).map((s) => ({
    name: s.code ? te(`stage.${s.code}` as "stage.new") : s.name,
    count: s.count,
    sum: s.sum,
  }));
  const sources = (stats?.leads_by_source ?? []).map((s) => ({
    name: te(`source.${s.source}` as "source.other"),
    count: s.count,
  }));
  const revenueByCourse = (stats?.revenue_by_course ?? []).map((c) => ({ name: c.course, revenue: c.revenue }));

  return (
    <>
      {forbidden && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <TriangleAlertIcon className="size-4" />
          {tc("forbiddenBanner")}
        </div>
      )}
      <PageHeader
        title={t("greeting", { name: user.fullName })}
        description={t("subtitle")}
        actions={<PeriodPicker range={range} from={from} to={to} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="group">
            <Card size="sm" className="h-full transition-colors group-hover:bg-muted/50">
              <CardContent className="space-y-1">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs">{k.label}</span>
                  <k.icon className={`size-4 ${k.warn ? "text-destructive" : ""}`} />
                </div>
                <div className={`text-2xl font-semibold tabular-nums ${k.warn ? "text-destructive" : ""}`}>{k.value}</div>
                {k.hint && <div className="text-xs text-muted-foreground">{k.hint}</div>}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("charts.funnel")}</CardTitle>
            <CardDescription>{t("charts.funnelDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <FunnelChart data={funnel} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("charts.leadsPerDay")}</CardTitle>
          </CardHeader>
          <CardContent>
            <LeadsPerDayChart data={stats?.leads_per_day ?? []} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("charts.leadsBySource")}</CardTitle>
          </CardHeader>
          <CardContent>
            <SourceChart data={sources} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("charts.revenueByCourse")}</CardTitle>
          </CardHeader>
          <CardContent>
            <RevenueByCourseChart data={revenueByCourse} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {isHeadOrAdmin(user) && (
          <Card>
            <CardHeader>
              <CardTitle>{t("charts.leaderboard")}</CardTitle>
              <CardDescription>{t("charts.leaderboardDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              {(stats?.top_managers ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noChartData")}</p>
              ) : (
                <ol className="space-y-2">
                  {stats!.top_managers.map((m, i) => (
                    <li key={m.owner_id} className="flex items-center gap-3 text-sm">
                      <span className="flex size-6 items-center justify-center rounded-full bg-muted text-xs font-medium">{i + 1}</span>
                      <span className="flex-1 truncate">{m.name}</span>
                      <span className="text-muted-foreground">{money(m.revenue)}</span>
                      <Badge variant="secondary">{m.won}</Badge>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{t("myTasksToday")}</CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noTasks")}</p>
            ) : (
              <ul className="space-y-2">
                {tasks.map((task) => {
                  const overdue = task.due_at ? Date.parse(task.due_at) < startOfToday : false;
                  return (
                    <li key={task.id}>
                      <Link href="/tasks" className="flex items-center gap-2 text-sm hover:text-primary">
                        <span className="flex-1 truncate">{task.title}</span>
                        {overdue && <Badge variant="destructive">{t("overdue")}</Badge>}
                        {task.due_at && (
                          <span className="text-xs text-muted-foreground">
                            {format.dateTime(new Date(task.due_at), { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" })}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("recentConversations")}</CardTitle>
          </CardHeader>
          <CardContent>
            {conversations.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noConversations")}</p>
            ) : (
              <ul className="space-y-2.5">
                {conversations.map((c) => {
                  const contact = Array.isArray(c.contacts) ? c.contacts[0] : c.contacts;
                  return (
                    <li key={c.id}>
                      <Link href="/inbox" className="flex items-start gap-2 text-sm hover:text-primary">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{contact?.full_name}</div>
                          <div className="truncate text-xs text-muted-foreground">{c.last_message_preview}</div>
                        </div>
                        {c.unread_count > 0 && <Badge>{c.unread_count}</Badge>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{t("aiTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <AiAskAnalytics />
        </CardContent>
      </Card>
    </>
  );
}
