import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadActorNames } from "@/lib/audit-actors";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { AuditFilters, AUDIT_ENTITIES } from "@/components/admin/audit-filters";
import { AuditTable, type AuditRow } from "@/components/admin/audit-table";
import { cn } from "cn";

const PAGE_SIZE = 20;

export default async function AdminAuditPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/audit">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"]);
  const t = await getTranslations("admin.audit");
  const tc = await getTranslations("common");

  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const entity = one(sp.entity);
  const action = one(sp.action);
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("audit_log")
    .select("id, action, entity, entity_id, details, created_at, actor_id", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (entity && AUDIT_ENTITIES.includes(entity)) query = query.eq("entity", entity);
  if (action && ["INSERT", "UPDATE", "DELETE"].includes(action)) query = query.eq("action", action);
  const { data, count } = await query;

  const actorNames = await loadActorNames(supabase, (data ?? []).map((r) => r.actor_id as string | null));
  const rows: AuditRow[] = (data ?? []).map((r) => {
    return { ...r, actor_name: r.actor_id ? (actorNames.get(r.actor_id as string) ?? null) : null } as AuditRow;
  });

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => {
    const q = new URLSearchParams();
    if (entity) q.set("entity", entity);
    if (action) q.set("action", action);
    if (p > 1) q.set("page", String(p));
    const qs = q.toString();
    return qs ? `/admin/audit?${qs}` : "/admin/audit";
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t("title")} description={t("description")} />
      <AuditFilters />
      <Card>
        <CardContent className="p-0">
          <AuditTable rows={rows} />
        </CardContent>
      </Card>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{t("pageOf", { page, pages, total })}</span>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link href={href(page - 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              <ChevronLeftIcon /> {tc("back")}
            </Link>
          ) : null}
          {page < pages ? (
            <Link href={href(page + 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              {t("next")} <ChevronRightIcon />
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
