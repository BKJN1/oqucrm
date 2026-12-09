import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRightIcon, BookOpenIcon, BriefcaseIcon, ContactIcon, MessageSquareIcon, UsersIcon } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadActorNames } from "@/lib/audit-actors";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { cn } from "cn";

const count = async (table: string) => {
  const supabase = await createClient();
  const { count } = await supabase.from(table).select("*", { count: "exact", head: true });
  return count ?? 0;
};

export default async function AdminOverviewPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"]);
  const t = await getTranslations("admin.overview");
  const tr = await getTranslations("enums.role");
  const format = await getFormatter();
  const supabase = await createClient();

  const [profiles, contacts, deals, courses, messages, audit] = await Promise.all([
    supabase.from("profiles").select("role"),
    count("contacts"),
    count("deals"),
    count("courses"),
    count("messages"),
    supabase
      .from("audit_log")
      .select("id, action, entity, entity_id, created_at, actor_id")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const actorNames = await loadActorNames(supabase, (audit.data ?? []).map((a) => a.actor_id as string | null));

  const byRole = { admin: 0, head: 0, manager: 0 } as Record<string, number>;
  for (const p of profiles.data ?? []) byRole[p.role] = (byRole[p.role] ?? 0) + 1;

  const stats = [
    { label: t("contacts"), value: contacts, icon: ContactIcon },
    { label: t("deals"), value: deals, icon: BriefcaseIcon },
    { label: t("courses"), value: courses, icon: BookOpenIcon },
    { label: t("messages"), value: messages, icon: MessageSquareIcon },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">{format.number(value)}</CardTitle>
              <CardAction><Icon className="size-5 text-muted-foreground" /></CardAction>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UsersIcon className="size-4" /> {t("usersByRole")}</CardTitle>
            <CardDescription>{t("totalUsers", { count: profiles.data?.length ?? 0 })}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(["admin", "head", "manager"] as const).map((r) => (
              <div key={r} className="flex items-center justify-between text-sm">
                <span>{tr(r)}</span>
                <Badge variant="secondary">{byRole[r]}</Badge>
              </div>
            ))}
            <Link href="/admin/users" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-2 w-full")}>
              {t("manageUsers")}
            </Link>
            <Link href="/courses" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full")}>
              {t("manageCourses")} <ArrowRightIcon />
            </Link>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("recentAudit")}</CardTitle>
            <CardAction>
              <Link href="/admin/audit" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
                {t("viewAll")} <ArrowRightIcon />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {(audit.data ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("noAudit")}</p>
            ) : (
              <ul className="divide-y">
                {(audit.data ?? []).map((a) => {
                  const actorName = a.actor_id ? actorNames.get(a.actor_id as string) : undefined;
                  return (
                    <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
                      <Badge variant={a.action === "INSERT" ? "default" : a.action === "DELETE" ? "destructive" : "secondary"}>
                        {a.action}
                      </Badge>
                      <span className="font-mono text-xs">{a.entity}</span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {actorName ?? t("system")}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {format.dateTime(new Date(a.created_at), { dateStyle: "short", timeStyle: "short" })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
