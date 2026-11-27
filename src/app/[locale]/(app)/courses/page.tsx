import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { BookOpenIcon, PlusIcon } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CourseActions } from "@/components/school/course-actions";
import { CourseDialog } from "@/components/school/course-dialog";

export default async function CoursesPage({ params, searchParams }: PageProps<"/[locale]/courses">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const showArchived = (await searchParams).archived === "1";

  const t = await getTranslations("courses");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const supabase = await createClient();
  const isAdmin = user.role === "admin";

  const [{ data: courses }, { data: groups }, { data: deals }, { data: stages }] = await Promise.all([
    supabase.from("courses").select("id, name, level, description, price_kzt, lessons_per_month, is_active").order("name"),
    supabase.from("groups").select("id, course_id"),
    supabase.from("deals").select("course_id, stage_id"),
    supabase.from("pipeline_stages").select("id, is_won, is_lost"),
  ]);

  // Counts per course: groups, and open deals (stage is neither won nor lost).
  const closedStages = new Set((stages ?? []).filter((s) => s.is_won || s.is_lost).map((s) => s.id));
  const groupCount = new Map<string, number>();
  for (const g of groups ?? []) groupCount.set(g.course_id, (groupCount.get(g.course_id) ?? 0) + 1);
  const dealCount = new Map<string, number>();
  for (const d of deals ?? []) {
    if (d.course_id && !closedStages.has(d.stage_id)) dealCount.set(d.course_id, (dealCount.get(d.course_id) ?? 0) + 1);
  }

  const visible = (courses ?? []).filter((c) => showArchived || c.is_active);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={isAdmin ? t("description") : `${t("description")} · ${t("readOnlyHint")}`}
        actions={
          <>
            <Button variant="outline" nativeButton={false} render={<Link href={showArchived ? "/courses" : "/courses?archived=1"} />}>
              {showArchived ? t("statusActive") : t("showArchived")}
            </Button>
            {isAdmin && (
              <CourseDialog
                trigger={
                  <Button>
                    <PlusIcon /> {t("new")}
                  </Button>
                }
              />
            )}
          </>
        }
      />

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-16 text-center">
          <BookOpenIcon className="size-8 text-muted-foreground" />
          <p className="font-medium">{t("empty")}</p>
          <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((c) => (
            <Card key={c.id} className={c.is_active ? undefined : "opacity-70"}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base">
                      <Link href={`/courses/${c.id}`} className="hover:underline">
                        {c.name}
                      </Link>
                    </CardTitle>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {c.level && <Badge variant="outline">{c.level}</Badge>}
                      <Badge variant={c.is_active ? "secondary" : "outline"}>{c.is_active ? t("statusActive") : t("statusArchived")}</Badge>
                    </div>
                  </div>
                  {isAdmin && <CourseActions course={c} />}
                </div>
              </CardHeader>
              <CardContent className="grid gap-3">
                <div>
                  <div className="text-2xl font-semibold">{tc("currency", { amount: format.number(c.price_kzt) })}</div>
                  <div className="text-sm text-muted-foreground">{t("lessonsShort", { count: c.lessons_per_month })}</div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-muted px-3 py-2">
                    <div className="text-xs text-muted-foreground">{t("groups")}</div>
                    <div className="font-medium">{groupCount.get(c.id) ?? 0}</div>
                  </div>
                  <div className="rounded-lg bg-muted px-3 py-2">
                    <div className="text-xs text-muted-foreground">{t("openDeals")}</div>
                    <div className="font-medium">{dealCount.get(c.id) ?? 0}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
