import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shell/page-header";
import { ContactsFilters } from "@/components/contacts/filters";
import { ContactsHeaderActions } from "@/components/contacts/header-actions";
import { ContactsTable } from "@/components/contacts/contacts-table";
import type { OwnerRow, TagRow } from "@/components/contacts/constants";
import { PAGE_SIZE, fetchContacts, parseFilters } from "./queries";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ContactsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const isHead = isHeadOrAdmin(user);
  const t = await getTranslations("contacts");

  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const filters = parseFilters((key) => first(sp[key]));
  const page = Math.max(1, Number.parseInt(first(sp.page) ?? "1", 10) || 1);

  const supabase = await createClient();
  const [{ rows, total }, tagsRes, ownersRes] = await Promise.all([
    fetchContacts(supabase, filters, [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1]),
    supabase.from("tags").select("id, name, color").order("name"),
    // owners are only needed by head/admin (owner filter, owner select, bulk assign)
    isHead ? supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name") : Promise.resolve({ data: [] }),
  ]);
  const tags = (tagsRes.data ?? []) as TagRow[];
  const owners = (ownersRes.data ?? []) as OwnerRow[];

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const query: Record<string, string> = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    if (p > 1) query.page = String(p);
    return { pathname: "/contacts" as const, query };
  };

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle", { count: total })} actions={<ContactsHeaderActions owners={owners} canPickOwner={isHead} />} />
      <ContactsFilters owners={owners} tags={tags} showOwner={isHead} />
      <ContactsTable rows={rows} owners={owners} tags={tags} isHead={isHead} />

      {total > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>{t("pageOf", { page, pages: pageCount })}</span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <ChevronLeft /> {t("prev")}
              </Link>
            ) : null}
            {page < pageCount ? (
              <Link href={pageHref(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t("next")} <ChevronRight />
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
