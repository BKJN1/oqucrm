import { NextResponse, type NextRequest } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { createServerClient } from "@supabase/ssr";
import { routing } from "@/i18n/routing";

const handleI18nRouting = createIntlMiddleware(routing);

const PUBLIC_PATHS = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  // 1) next-intl decides locale redirects/rewrites and builds the response.
  const response = handleI18nRouting(request);

  // 2) Supabase refreshes the session ON THE SAME response (otherwise users get logged out randomly).
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const isAuthed = Boolean(data?.claims?.sub);

  // 3) Optimistic redirect only. Real authorization is RLS + requireUser()/requireRole() on the server.
  const segments = request.nextUrl.pathname.split("/");
  const locale = routing.locales.includes(segments[1] as never) ? segments[1] : routing.defaultLocale;
  const pathWithoutLocale = "/" + segments.slice(2).join("/");
  const isPublic = PUBLIC_PATHS.some((p) => pathWithoutLocale.startsWith(p));

  if (!isAuthed && !isPublic && response.status < 300) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/login`;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

export const config = {
  // Skip API routes (Telegram webhook etc.), Next internals and static files.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
