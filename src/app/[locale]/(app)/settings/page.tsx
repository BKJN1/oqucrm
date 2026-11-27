import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LanguageSelect, PasswordForm, ProfileForm } from "@/components/dashboard/settings-forms";

export default async function SettingsPage({ params }: PageProps<"/[locale]/settings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("settings");
  const tc = await getTranslations("common");
  const tr = await getTranslations("enums.role");

  const supabase = await createClient();
  const [{ data: profile }, { data: org }] = await Promise.all([
    supabase.from("profiles").select("phone").eq("id", user.id).single(),
    supabase.from("organizations").select("name").eq("id", user.orgId).single(),
  ]);

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("profile")}</CardTitle>
            <CardDescription>{t("profileDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm fullName={user.fullName} phone={profile?.phone ?? ""} />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("account")}</CardTitle>
              <CardDescription>{t("accountDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{tc("email")}</span>
                <span>{user.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{tc("role")}</span>
                <Badge variant="secondary">{tr(user.role)}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t("organization")}</span>
                <span>{org?.name}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("languageTitle")}</CardTitle>
              <CardDescription>{t("languageDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <LanguageSelect />
            </CardContent>
          </Card>
        </div>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>{t("password")}</CardTitle>
            <CardDescription>{t("passwordDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="max-w-sm">
            <PasswordForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
