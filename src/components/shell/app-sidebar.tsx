"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/lib/auth";
import { NAV_ITEMS } from "./nav-items";

const SECTIONS = ["sectionWork", "sectionSchool", "sectionSystem"] as const;

export function AppSidebar({ role, onNavigate }: { role: AppRole; onNavigate?: () => void }) {
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const pathname = usePathname();

  return (
    <nav className="flex h-full flex-col gap-4 p-3">
      <Link href="/dashboard" className="flex items-center gap-2 px-2 py-1" onClick={onNavigate}>
        <div className="flex size-8 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">O</div>
        <div className="leading-tight">
          <div className="font-semibold">{tc("appName")}</div>
          <div className="text-xs text-muted-foreground">{tc("tagline")}</div>
        </div>
      </Link>
      {SECTIONS.map((section) => {
        const items = NAV_ITEMS.filter((i) => i.section === section && (!i.roles || i.roles.includes(role)));
        if (!items.length) return null;
        return (
          <div key={section} className="space-y-1">
            <div className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{t(section)}</div>
            {items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                    active && "bg-muted font-medium text-foreground",
                    !active && "text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" />
                  {t(item.key)}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
