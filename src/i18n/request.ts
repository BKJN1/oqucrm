import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing, namespaces } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  const entries = await Promise.all(
    namespaces.map(async (ns) => {
      const mod = await import(`../../messages/${locale}/${ns}.json`);
      return [ns, mod.default] as const;
    }),
  );

  return {
    locale,
    messages: Object.fromEntries(entries),
    timeZone: "Asia/Almaty",
    // Reference time for relative dates ("2 min ago") so server and client agree.
    now: new Date(),
  };
});
