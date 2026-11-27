import "server-only";
import { cache } from "react";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

export type AppRole = "admin" | "head" | "manager";

export type CurrentUser = {
  id: string;
  email: string | null;
  fullName: string;
  role: AppRole;
  orgId: string;
  locale: string;
};

/** Returns the signed-in user's profile, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, org_id, locale, is_active")
    .eq("id", userId)
    .single();
  if (!profile || !profile.is_active) return null;

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role as AppRole,
    orgId: profile.org_id,
    locale: profile.locale,
  };
});

/** Use at the top of every protected page and server action. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    const locale = await getLocale();
    redirect({ href: "/login", locale });
  }
  return user!;
}

/** Server-side role gate. Pages: redirects to dashboard. Actions: throws (catch -> {error:"forbidden"}). */
export async function requireRole(roles: AppRole[], opts: { mode?: "redirect" | "throw" } = {}) {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    if (opts.mode === "throw") throw new ForbiddenError();
    const locale = await getLocale();
    redirect({ href: "/dashboard?forbidden=1", locale });
  }
  return user;
}

export class ForbiddenError extends Error {
  constructor() {
    super("forbidden");
  }
}

export const isHeadOrAdmin = (u: CurrentUser) => u.role === "admin" || u.role === "head";
