import { setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { MobileNav } from "@/components/shell/mobile-nav";
import { UserMenu } from "@/components/shell/user-menu";
import { LocaleSwitcher } from "@/components/shell/locale-switcher";
import { ThemeSwitcher } from "@/components/shell/theme-switcher";
import { createClient } from "@/lib/supabase/server";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { NOTIFICATION_SELECT, type NotificationRow } from "@/components/notifications/types";
import { GlobalSearch } from "@/components/search/global-search";

export default async function AppLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const supabase = await createClient();
  const [listRes, unreadRes] = await Promise.all([
    supabase.from("notifications").select(NOTIFICATION_SELECT).eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_read", false),
  ]);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r bg-sidebar md:block">
        <AppSidebar role={user.role} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
          <MobileNav role={user.role} />
          <div className="flex-1">
            <GlobalSearch />
          </div>
          <NotificationBell
            userId={user.id}
            initialItems={(listRes.data ?? []) as NotificationRow[]}
            initialUnread={unreadRes.count ?? 0}
          />
          <ThemeSwitcher />
          <LocaleSwitcher />
          <UserMenu name={user.fullName} email={user.email} role={user.role} />
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
