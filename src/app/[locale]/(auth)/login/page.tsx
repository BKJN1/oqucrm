import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LocaleSwitcher } from "@/components/shell/locale-switcher";
import { ThemeSwitcher } from "@/components/shell/theme-switcher";
import { Link } from "@/i18n/navigation";
import { LogoMark } from "@/components/shell/logo";
import { LoginForm } from "./login-form";

export default async function LoginPage({ params }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-muted/40 p-4">
      <div className="absolute top-4 right-4 flex gap-2">
        <ThemeSwitcher />
        <LocaleSwitcher />
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <LogoMark className="mb-2 size-11" />
          <CardTitle>{t("loginTitle")}</CardTitle>
          <CardDescription>{t("loginSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <LoginForm />
          <p className="text-center text-sm text-muted-foreground">
            {t("noAccount")}{" "}
            <Link href="/signup" className="font-medium text-primary underline-offset-4 hover:underline">
              {t("signUp")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
