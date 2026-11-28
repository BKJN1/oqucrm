"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRightIcon, SearchIcon } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { ENTITY_ICON, ENTITY_TYPES, Highlight, entityGroup, resultHref, type SearchResult } from "./entity";
import { matchPages } from "./pages";

type Status = "idle" | "loading" | "done" | "error";

/** Header search button + Cmd/Ctrl+K dialog. Results come from GET /api/search (debounced 250 ms). */
export function GlobalSearch() {
  const t = useTranslations("search");
  const tc = useTranslations("common");
  const te = useTranslations("search.entity");
  const tn = useTranslations("nav");
  const ts = useTranslations("search.pageSynonyms");
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const abortRef = useRef<AbortController | null>(null);

  // Cmd/Ctrl+K toggles the dialog from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Debounced fetch. Each new query aborts the previous request, so stale answers never show.
  useEffect(() => {
    abortRef.current?.abort();
    const q = query.trim();
    if (!q) return; // nothing to fetch; the UI shows the "idle" hint whenever the query is empty
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=5`, { signal: controller.signal });
        if (!res.ok) throw new Error("search failed");
        const json = (await res.json()) as { results: SearchResult[] };
        setResults(json.results);
        setStatus("done");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setStatus("error");
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setQuery("");
  }

  const q = query.trim();
  const view: Status = q ? status : "idle";
  const shown = q ? results : [];
  const pages = matchPages(q, (k) => tn(k), (k) => (ts.has(k) ? ts(k) : null));

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="w-full max-w-sm justify-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <SearchIcon />
        <span className="flex-1 truncate text-left">{tc("searchPlaceholder")}</span>
        <kbd className="pointer-events-none hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">⌘K</kbd>
      </Button>

      <CommandDialog open={open} onOpenChange={onOpenChange} title={t("title")} description={t("typeToSearch")} className="sm:max-w-xl">
        {/* shouldFilter=false: the database already filtered and ranked the results. */}
        <Command shouldFilter={false}>
          <CommandInput value={query} onValueChange={setQuery} placeholder={t("inputPlaceholder")} />
          <CommandList className="max-h-96">
            {view === "idle" && pages.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{t("typeToSearch")}</p>}
            {view === "loading" && shown.length === 0 && pages.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">{t("searching")}</p>
            )}
            {view === "error" && <p className="py-8 text-center text-sm text-destructive">{t("error")}</p>}
            {view === "done" && shown.length === 0 && pages.length === 0 && (
              <div className="py-8 text-center">
                <p className="text-sm">{t("noResults", { q })}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("noResultsHint")}</p>
              </div>
            )}

            {pages.length > 0 && (
              <CommandGroup heading={te("page")}>
                {pages.map((p) => (
                  <CommandItem key={p.href} value={`page-${p.href}`} onSelect={() => go(p.href)}>
                    <p.icon className="text-muted-foreground" />
                    <span className="truncate font-medium">{p.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {ENTITY_TYPES.map((type) => {
              const items = shown.filter((r) => entityGroup(r.entity) === type);
              if (items.length === 0) return null;
              return (
                <CommandGroup key={type} heading={te(type)}>
                  {items.map((r) => (
                    <CommandItem key={`${r.entity}-${r.id}`} value={`${r.entity}-${r.id}`} onSelect={() => go(resultHref(r))}>
                      {(() => {
                        const Icon = ENTITY_ICON[r.entity];
                        return <Icon className="text-muted-foreground" />;
                      })()}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">
                          <Highlight text={r.title} query={q} />
                        </div>
                        {r.subtitle && (
                          <div className="truncate text-xs text-muted-foreground">
                            <Highlight text={r.subtitle} query={q} />
                          </div>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}

            {q && view !== "error" && (
              <CommandGroup>
                <CommandItem value="see-all" onSelect={() => go(`/search?q=${encodeURIComponent(q)}`)}>
                  <ArrowRightIcon className="text-muted-foreground" />
                  <span className="truncate">{t("seeAll", { q })}</span>
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
          <div className="flex items-center gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
            <span><kbd className="font-mono">↑↓</kbd> {t("navigate")}</span>
            <span><kbd className="font-mono">↵</kbd> {t("open")}</span>
            <span className="ml-auto"><kbd className="font-mono">Esc</kbd></span>
          </div>
        </Command>
      </CommandDialog>
    </>
  );
}
