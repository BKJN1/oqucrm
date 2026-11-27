"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { SearchIcon } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ENTITY_ICON, ENTITY_TYPES, Highlight, resultHref, type SearchResult } from "./entity";

/** Full results page body: search box + tabs (All / per entity type) with counts. */
export function SearchResults({ query, results }: { query: string; results: SearchResult[] }) {
  const t = useTranslations("search");
  const te = useTranslations("search.entity");
  const router = useRouter();
  const [value, setValue] = useState(query);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    router.push(`/search?q=${encodeURIComponent(value.trim())}`);
  }

  const counts = Object.fromEntries(ENTITY_TYPES.map((type) => [type, results.filter((r) => r.entity === type).length]));

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="flex max-w-xl gap-2">
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={t("inputPlaceholder")} autoFocus />
        <Button type="submit">
          <SearchIcon />
          {t("title")}
        </Button>
      </form>

      {!query ? (
        <p className="text-sm text-muted-foreground">{t("typeToSearch")}</p>
      ) : results.length === 0 ? (
        <div className="py-10 text-center">
          <p>{t("noResults", { q: query })}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("noResultsHint")}</p>
        </div>
      ) : (
        <Tabs defaultValue="all">
          <TabsList>
            <TabsTrigger value="all">
              {t("all")} <Badge variant="secondary">{results.length}</Badge>
            </TabsTrigger>
            {ENTITY_TYPES.filter((type) => counts[type] > 0).map((type) => (
              <TabsTrigger key={type} value={type}>
                {te(type)} <Badge variant="secondary">{counts[type]}</Badge>
              </TabsTrigger>
            ))}
          </TabsList>
          {["all", ...ENTITY_TYPES].map((tab) => (
            <TabsContent key={tab} value={tab}>
              <Card>
                <CardContent className="divide-y">
                  {results
                    .filter((r) => tab === "all" || r.entity === tab)
                    .map((r) => {
                      const Icon = ENTITY_ICON[r.entity];
                      return (
                        <Link
                          key={`${r.entity}-${r.id}`}
                          href={resultHref(r)}
                          className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 hover:text-primary"
                        >
                          <Icon className="size-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">
                              <Highlight text={r.title} query={query} />
                            </div>
                            {r.subtitle && (
                              <div className="truncate text-xs text-muted-foreground">
                                <Highlight text={r.subtitle} query={query} />
                              </div>
                            )}
                          </div>
                          {tab === "all" && <Badge variant="outline">{te(r.entity)}</Badge>}
                        </Link>
                      );
                    })}
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
