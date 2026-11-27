import { getTranslations, setRequestLocale } from "next-intl/server";
import { AlertTriangleIcon, PlusIcon, UsersIcon } from "lucide-react";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GroupActions } from "@/components/school/group-actions";
import { GroupDialog } from "@/components/school/group-dialog";
import { LessonsBadge } from "@/components/school/risk-badge";

export default async function GroupsPage({ params }: PageProps<"/[locale]/groups">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const canManage = isHeadOrAdmin(user);

  const t = await getTranslations("groups");
  const supabase = await createClient();

  const [{ data: groups }, { data: courses }, { data: members }, { data: highRisk }] = await Promise.all([
    supabase
      .from("groups")
      .select("id, course_id, name, teacher_name, schedule, capacity, start_date, is_active, courses(name)")
      .order("name"),
    supabase.from("courses").select("id, name").order("name"),
    supabase.from("group_members").select("group_id"),
    // `member_risk` is the SQL view that holds the churn-risk rule.
    supabase.from("member_risk").select("group_id, contact_id, lessons_left, absences_last3").eq("risk", "high").limit(50),
  ]);

  const memberCount = new Map<string, number>();
  for (const m of members ?? []) memberCount.set(m.group_id, (memberCount.get(m.group_id) ?? 0) + 1);

  // The view has no FK metadata, so names are looked up separately.
  const riskContactIds = [...new Set((highRisk ?? []).map((r) => r.contact_id as string))];
  const { data: riskContacts } = riskContactIds.length
    ? await supabase.from("contacts").select("id, full_name").in("id", riskContactIds)
    : { data: [] as { id: string; full_name: string }[] };
  const contactName = new Map((riskContacts ?? []).map((c) => [c.id, c.full_name]));
  const groupName = new Map((groups ?? []).map((g) => [g.id, g.name]));

  return (
    <>
      <PageHeader
        title={t("title")}
        description={canManage ? t("description") : `${t("description")} · ${t("readOnlyHint")}`}
        actions={
          canManage && (
            <GroupDialog
              courses={courses ?? []}
              trigger={
                <Button>
                  <PlusIcon /> {t("new")}
                </Button>
              }
            />
          )
        }
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangleIcon className="size-4 text-red-600" /> {t("atRiskTitle")}
          </CardTitle>
          <CardDescription>
            {t("atRiskDescription")}. {t("risk.rule")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(highRisk ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("atRiskEmpty")}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {(highRisk ?? []).map((r) => (
                <li key={`${r.group_id}-${r.contact_id}`} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{contactName.get(r.contact_id) ?? "—"}</div>
                    <Link href={`/groups/${r.group_id}`} className="truncate text-xs text-muted-foreground hover:underline">
                      {groupName.get(r.group_id) ?? "—"}
                    </Link>
                    <div className="text-xs text-muted-foreground">{t("absencesLast3", { count: r.absences_last3 })}</div>
                  </div>
                  <LessonsBadge value={r.lessons_left} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {(groups ?? []).length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-16 text-center">
          <UsersIcon className="size-8 text-muted-foreground" />
          <p className="font-medium">{t("empty")}</p>
          <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("name")}</TableHead>
                <TableHead>{t("course")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("teacher")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("schedule")}</TableHead>
                <TableHead className="min-w-36">{t("members")}</TableHead>
                <TableHead>{t("active")}</TableHead>
                {canManage && <TableHead className="w-28" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(groups ?? []).map((g) => {
                const count = memberCount.get(g.id) ?? 0;
                const pct = Math.min(100, Math.round((count / g.capacity) * 100));
                const course = g.courses as { name: string } | { name: string }[] | null;
                const courseName = Array.isArray(course) ? course[0]?.name : course?.name;
                return (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium">
                      <Link href={`/groups/${g.id}`} className="hover:underline">
                        {g.name}
                      </Link>
                    </TableCell>
                    <TableCell>{courseName ?? "—"}</TableCell>
                    <TableCell className="hidden md:table-cell">{g.teacher_name ?? "—"}</TableCell>
                    <TableCell className="hidden lg:table-cell">{g.schedule ?? "—"}</TableCell>
                    <TableCell>
                      <div className="grid gap-1">
                        <span className="text-xs tabular-nums">{t("membersCount", { count, capacity: g.capacity })}</span>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div className={pct >= 100 ? "h-full bg-red-500" : pct >= 80 ? "h-full bg-amber-500" : "h-full bg-primary"} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={g.is_active ? "secondary" : "outline"}>{g.is_active ? t("statusActive") : t("statusInactive")}</Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell>
                        <GroupActions group={g} courses={courses ?? []} />
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
