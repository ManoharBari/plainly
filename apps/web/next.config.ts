import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  transpilePackages: [
    "@plainly/shared",
    "@plainly/db",
    "@plainly/rules",
    "@plainly/ai",
    "@plainly/normalizer",
    "@plainly/storage",
  ],
  serverExternalPackages: ["@prisma/client"],
  outputFileTracingIncludes: {
    "/api/**": [
      "../../node_modules/.pnpm/@prisma+client*/node_modules/.prisma/client/**",
    ],
  },
};

export default withNextIntl(nextConfig);
