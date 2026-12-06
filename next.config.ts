import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Points at the request config next-intl reads per request (locale, messages, time zone).
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Sample-data avatars and document previews (P3). No other remote hosts.
    remotePatterns: [
      { protocol: "https", hostname: "i.pravatar.cc" },
      { protocol: "https", hostname: "picsum.photos" },
    ],
  },
  experimental: {
    // Tree-shake the barrel imports of the heaviest icon/util packages.
    optimizePackageImports: ["lucide-react", "date-fns", "recharts", "radix-ui"],
    // Onboarding documents (6 Dec 2026) reach the API through a server
    // action: the API takes files up to 10 MB, plus the form's own bytes.
    // Both limits default lower (actions 1 MB) or equal (proxy 10 MB).
    serverActions: { bodySizeLimit: "12mb" },
    proxyClientMaxBodySize: "12mb",
  },
};

export default withNextIntl(nextConfig);
