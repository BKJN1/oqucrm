"use server";

import { z } from "zod";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

const LoginSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

export type AuthState = { error?: string } | undefined;

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = LoginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalidCredentials" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "invalidCredentials" };
  if (!(await isActiveProfile(supabase))) {
    await supabase.auth.signOut();
    return { error: "pendingActivation" };
  }

  const locale = await getLocale();
  redirect({ href: "/dashboard", locale });
}

const SignupSchema = LoginSchema.extend({ fullName: z.string().min(2) });

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = SignupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "validation" };

  const locale = await getLocale();
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    // user_metadata is user-controlled: only harmless fields here (role is NEVER read from it).
    options: { data: { full_name: parsed.data.fullName, locale } },
  });
  if (error) return { error: error.code === "user_already_exists" ? "duplicate" : "unknown" };

  // Self sign-ups start INACTIVE (an admin activates them in Admin → Users).
  // Only the very first user of an empty system becomes an active admin.
  if (!(await isActiveProfile(supabase))) {
    await supabase.auth.signOut();
    return { error: "pendingActivation" };
  }
  redirect({ href: "/dashboard", locale });
}

async function isActiveProfile(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data: claims } = await supabase.auth.getClaims();
  const id = claims?.claims?.sub;
  if (!id) return false;
  const { data } = await supabase.from("profiles").select("is_active").eq("id", id).maybeSingle();
  return Boolean(data?.is_active);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const locale = await getLocale();
  redirect({ href: "/login", locale });
}
