import type { NextConfig } from "next";

/**
 * One origin: the browser only talks to this app, and Next forwards the API calls:
 *
 *   /api/repair/*  → Gecko.Repair.Api (5500)   first: the more specific rule
 *   /api/*         → Platform API (5100)       branches, masters, Revenue
 *   /auth/*        → Platform API (5100)       login, refresh, logout, me
 *
 * The refresh cookie is HttpOnly + Secure + SameSite=Strict on Path=/auth: against the real APIs run
 * `npm run dev:https`, else a reload signs you out. With NEXT_PUBLIC_REPAIR_API_MOCK=1 nothing is forwarded.
 */
const REPAIR_API_ORIGIN = resolveOrigin("REPAIR_API_ORIGIN", "http://localhost:5500");
const PLATFORM_API_ORIGIN = resolveOrigin("PLATFORM_API_ORIGIN", "http://localhost:5100");

function resolveOrigin(name: string, devDefault: string): string {
  const configured = process.env[name]?.trim().replace(/\/+$/, "");
  if (process.env.NODE_ENV !== "production") return configured || devDefault;
  if (!configured) return devDefault;
  if (!configured.startsWith("https://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(configured))
    throw new Error(`${name} must be https:// in production (got ${configured}).`);
  return configured;
}

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/repair/:path*", destination: `${REPAIR_API_ORIGIN}/api/repair/:path*` },
      { source: "/api/:path*", destination: `${PLATFORM_API_ORIGIN}/api/:path*` },
      { source: "/auth/:path*", destination: `${PLATFORM_API_ORIGIN}/auth/:path*` },
    ];
  },
};

export default nextConfig;
