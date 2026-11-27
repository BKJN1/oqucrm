import { setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { AdminNav } from "@/components/admin/admin-nav";

/**
 * Server-side role gate for the WHOLE /admin section (including /admin/telegram):
 * non-admins are redirected to /dashboard?forbidden=1 before anything renders.
 * Every page below calls requireRole again (defence in depth).
 */
export default async function AdminLayout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"]);

  return (
    <div className="flex flex-col gap-6 md:flex-row">
      <AdminNav />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
