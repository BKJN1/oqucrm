import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // CRM pages are per-user and fully dynamic (cookies/session), so Cache Components stay OFF.
  // Do not turn this on: every page would need <Suspense> around cookie access.
  cacheComponents: false,
  // Hide the dev-only "N / Issues" badge (it gets into screenshots for the slides).
  devIndicators: false,
  // Manager file uploads go through a server action; Vercel caps a request body at about 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
