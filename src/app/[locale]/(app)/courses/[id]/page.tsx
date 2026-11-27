import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CourseActions } from "@/components/school/course-actions";

export default async function CourseDetailPage({ params }: PageProps<"/[locale]/courses/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser();

  const t = await getTranslations("courses");
  const tg = await getTranslations("groups");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const supabase = await createClient();

  const { data: course } = await supabase
    .from("courses")
    .select("id, name, level, description, price_kzt, lessons_per_month, is_active")
    .eq("id", id)
    .maybeSingle();
  if (!course) notFound();

  const [{ data: groups }, { data: deals }, { data: stages }, { data: members }] = await Promise.all([
    supabase.from("groups").select("id, name, teacher_name, schedule, capacity, is_active").eq("course_id", id).order("name"),
    supabase.from("deals").select("id, stage_id").eq("course_id", id),
    supabase.from("pipeline_stages").select("id, is_won, is_lost"),
    supabase.from("group_members").select("group_id, groups!inner(course_id)").eq("groups.course_id", id),
  ]);

  const closed = new Set((stages ?? []).filter((s) => s.is_won || s.is_lost).map((s) => s.id));
  const openDeals = (deals ?? []).filter((d) => !closed.has(d.stage_id)).length;
  const memberCount = new Map<string, number>();
  for (const m of members ?? []) memberCount.set(m.group_id, (memberCount.get(m.group_id) ?? 0) + 1);

  return (
    <>
      <Button variant="ghost" size="sm" className="mb-2" nativeButton={false} render={<Link href="/courses" />}>
        <ArrowLeftIcon /> {t("backToList")}
      </Button>
      <PageHeader
        title={course.name}
        description={course.description ?? undefined}
        actions={user.role === "admin" ? <CourseActions course={course} redirectAfterDelete /> : undefined}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("price")} value={tc("currency", { amount: format.number(course.price_kzt) })} />
        <Stat label={t("lessonsPerMonth")} value={String(course.lessons_per_month)} />
        <Stat label={t("groups")} value={String(groups?.length ?? 0)} />
        <Stat label={t("openDeals")} value={String(openDeals)} />
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {course.level && <Badge variant="outline">{course.level}</Badge>}
        <Badge variant={course.is_active ? "secondary" : "outline"}>{course.is_active ? t("statusActive") : t("statusArchived")}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("groupsOfCourse")}</CardTitle>
        </CardHeader>
        <CardContent>
          {(groups ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("noGroups")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{tg("name")}</TableHead>
                  <TableHead>{t("teacher")}</TableHead>
                  <TableHead>{t("schedule")}</TableHead>
                  <TableHead>{t("members")}</TableHead>
                  <TableHead>{tg("active")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(groups ?? []).map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium">
                      <Link href={`/groups/${g.id}`} className="hover:underline">
                        {g.name}
                      </Link>
                    </TableCell>
                    <TableCell>{g.teacher_name ?? "—"}</TableCell>
                    <TableCell>{g.schedule ?? "—"}</TableCell>
                    <TableCell>{tg("membersCount", { count: memberCount.get(g.id) ?? 0, capacity: g.capacity })}</TableCell>
                    <TableCell>
                      <Badge variant={g.is_active ? "secondary" : "outline"}>{g.is_active ? tg("statusActive") : tg("statusInactive")}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border px-4 py-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
    </div>
  );
}
