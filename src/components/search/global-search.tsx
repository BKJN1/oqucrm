"use client";

// PLACEHOLDER — owned by the Search work package. Replace with the Cmd+K dialog
// that calls the `search_all` RPC and shows results grouped by entity.
import { useTranslations } from "next-intl";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function GlobalSearch() {
  const t = useTranslations("common");
  return (
    <Button variant="outline" size="sm" className="w-full max-w-sm justify-start text-muted-foreground">
      <SearchIcon />
      {t("searchPlaceholder")}
    </Button>
  );
}
