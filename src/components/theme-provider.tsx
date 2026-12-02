"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Light / dark / system theme: next-themes puts the `dark` class on <html>, globals.css has the dark tokens. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange storageKey="oqucrm-theme">
      {children}
    </NextThemesProvider>
  );
}
