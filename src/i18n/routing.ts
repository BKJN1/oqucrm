import { defineRouting } from "next-intl/routing";

export const locales = ["en", "ru", "kk"] as const;
export type Locale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "ru",
  localePrefix: "always",
});

/**
 * Message namespaces. Each namespace lives in messages/<locale>/<namespace>.json
 * so parallel work on different features never edits the same file.
 * Add a namespace here AND create the file for every locale.
 */
export const namespaces = [
  "common",
  "nav",
  "auth",
  "dashboard",
  "contacts",
  "deals",
  "tasks",
  "inbox",
  "courses",
  "groups",
  "payments",
  "admin",
  "search",
  "notifications",
  "ai",
  "settings",
  "enums",
  "errors",
] as const;
