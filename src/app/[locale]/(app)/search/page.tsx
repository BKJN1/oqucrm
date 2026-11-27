import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { SearchResults } from "@/components/search/search-results";
import type { SearchResult } from "@/components/search/entity";

export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/search">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);
  const t = await getTranslations("search");

  let results: SearchResult[] = [];
  if (q) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("search_all", { q, per_type: 50 });
    results = (data ?? []) as SearchResult[];
  }

  return (
    <>
      <PageHeader title={t("title")} description={t("pageDescription")} />
      <SearchResults key={q} query={q} results={results} />
    </>
  );
}
