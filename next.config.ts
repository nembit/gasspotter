import type { NextConfig } from "next";

/** The website without a server, for hosts like GitHub Pages. Always demo data: see src/static/. */
const isStatic = process.env.NEXT_PUBLIC_STATIC_DEMO === "1";

const nextConfig: NextConfig = {
  // Cache Components stays off on purpose: provider responses must never be cached.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
    // The full ZIP package is 5 MB, so the static site loads a compact table instead.
    resolveAlias: isStatic ? { zipcodes: "./src/static/zipcodes.ts" } : undefined,
  },
  // Files ending in ".server.ts" exist only with a server, ".static.tsx" only without one.
  pageExtensions: [isStatic ? "static.tsx" : "server.tsx", ...(isStatic ? [] : ["server.ts"]), "tsx", "ts"],
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  ...(isStatic
    ? { output: "export" as const }
    : {
        async headers() {
          return [
            {
              source: "/:path*",
              headers: [
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "X-Frame-Options", value: "DENY" },
                { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
