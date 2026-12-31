import type { NextConfig } from "next";
import { approvedOrigin } from "./src/lib/ru-origin";

/** Supabase Storage host for product photos; empty when the env is not set at build time. */
function supabaseImagePatterns(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return [];
  const url = new URL(approvedOrigin(raw, process.env.LAKOMIO_RU_SUPABASE_ORIGIN));
  return [
    {
      protocol: url.protocol === "http:" ? "http" : "https",
      hostname: url.hostname,
      port: url.port,
      pathname: "/storage/v1/object/public/product-photos/**",
    },
  ];
}

const nextConfig: NextConfig = {
  typedRoutes: true,
  experimental: {
    proxyClientMaxBodySize: "26mb",
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: { maximumRedirects: 0, remotePatterns: supabaseImagePatterns() },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
