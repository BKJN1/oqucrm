"use client";
import { useTranslations } from "next-intl";
import {
  LayoutDashboardIcon, UsersIcon, KanbanSquareIcon, TagsIcon, MessageSquareTextIcon,
  BuildingIcon, ScrollTextIcon, SendIcon, BotIcon, type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { Link, usePathname } from "@/i18n/navigation";

const ITEMS: { href: string; key: string; icon: LucideIcon }[] = [
  { href: "/admin", key: "overview", icon: LayoutDashboardIcon },
  { href: "/admin/users", key: "users", icon: UsersIcon },
  { href: "/admin/stages", key: "stages", icon: KanbanSquareIcon },
  { href: "/admin/tags", key: "tags", icon: TagsIcon },
  { href: "/admin/templates", key: "templates", icon: MessageSquareTextIcon },
  { href: "/admin/organization", key: "organization", icon: BuildingIcon },
  { href: "/admin/audit", key: "audit", icon: ScrollTextIcon },
  { href: "/admin/telegram", key: "telegram", icon: SendIcon },
  { href: "/admin/auto-reply", key: "autoReply", icon: BotIcon },
];

/** Left tab navigation of the admin panel (horizontal scroll on phones). */
export function AdminNav() {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:w-52 md:shrink-0 md:flex-col md:overflow-visible" aria-label={t("label")}>
      {ITEMS.map(({ href, key, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
